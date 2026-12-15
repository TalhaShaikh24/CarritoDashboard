// Global jQuery AJAX auth & token-refresh interceptor for CarritoWebAPI requests
(function setupGlobalAuthAjaxInterceptor() {
    if (typeof $ === 'undefined' || typeof $.ajax !== 'function') {
        return;
    }

    const originalAjax = $.ajax;

    function getBaseApiUrl() {
        return (window.baseApiUrl || '').replace(/\/+$/, '').toLowerCase();
    }

    function isBaseApiRequest(url) {
        const base = getBaseApiUrl();
        if (!base || !url) return false;
        const target = String(url).toLowerCase();
        return target === base || target.startsWith(base + '/') || target.startsWith(base + '?');
    }

    function isAnonymousAuthEndpoint(url) {
        const base = getBaseApiUrl();
        if (!base || !url) return false;
        const relative = String(url).slice(base.length).split('?')[0].toLowerCase();
        return /^\/api\/auth\/(login|sendotp|resendotp|validateotp|refresh|logout)\/?$/.test(relative);
    }

    function invokeCallback(cb, context, args) {
        if (!cb) return;
        if (Array.isArray(cb)) {
            cb.forEach(function (fn) {
                if (typeof fn === 'function') fn.apply(context, args);
            });
        } else if (typeof cb === 'function') {
            cb.apply(context, args);
        }
    }

    $.ajax = function (url, options) {
        let settings;
        if (typeof url === 'object' && url !== null) {
            settings = $.extend({}, url);
        } else {
            settings = $.extend({}, options || {}, { url: url });
        }

        if (settings._skipAuthInterceptor || !isBaseApiRequest(settings.url) || typeof AuthHelper === 'undefined') {
            return originalAjax.call(this, settings);
        }

        if (isAnonymousAuthEndpoint(settings.url)) {
            settings.headers = $.extend({}, settings.headers || {});
            if (!settings.headers['X-DeviceId']) {
                settings.headers['X-DeviceId'] = AuthHelper.getDeviceId();
            }
            return originalAjax.call(this, settings);
        }

        const jQueryContext = this;
        const dfd = $.Deferred();
        const callbackContext = settings.context || settings;
        const successCb = settings.success;
        const errorCb = settings.error;
        const completeCb = settings.complete;

        let activeXhr = null;
        let aborted = false;

        const proxy = dfd.promise({
            readyState: 0,
            status: 0,
            statusText: '',
            responseText: undefined,
            responseJSON: undefined,
            responseXML: undefined,
            getResponseHeader: function (name) {
                return activeXhr && typeof activeXhr.getResponseHeader === 'function'
                    ? activeXhr.getResponseHeader(name)
                    : null;
            },
            getAllResponseHeaders: function () {
                return activeXhr && typeof activeXhr.getAllResponseHeaders === 'function'
                    ? activeXhr.getAllResponseHeaders()
                    : '';
            },
            setRequestHeader: function (name, value) {
                if (activeXhr && typeof activeXhr.setRequestHeader === 'function') {
                    activeXhr.setRequestHeader(name, value);
                } else {
                    settings.headers = $.extend({}, settings.headers || {});
                    settings.headers[name] = value;
                }
                return this;
            },
            overrideMimeType: function (type) {
                if (activeXhr && typeof activeXhr.overrideMimeType === 'function') {
                    activeXhr.overrideMimeType(type);
                } else {
                    settings.mimeType = type;
                }
                return this;
            },
            statusCode: function () {
                return this;
            },
            abort: function (statusText) {
                aborted = true;
                if (activeXhr && typeof activeXhr.abort === 'function') {
                    activeXhr.abort(statusText);
                }
                return this;
            }
        });

        function syncFromXhr(xhr) {
            if (!xhr) return;
            proxy.readyState = xhr.readyState;
            proxy.status = xhr.status;
            proxy.statusText = xhr.statusText;
            proxy.responseText = xhr.responseText;
            proxy.responseJSON = xhr.responseJSON;
            proxy.responseXML = xhr.responseXML;
        }

        function resolveFinal(data, textStatus, xhr) {
            syncFromXhr(xhr);
            invokeCallback(successCb, callbackContext, [data, textStatus, xhr]);
            dfd.resolveWith(callbackContext, [data, textStatus, xhr]);
            invokeCallback(completeCb, callbackContext, [xhr, textStatus]);
        }

        function rejectFinal(xhr, textStatus, errorThrown) {
            syncFromXhr(xhr);
            invokeCallback(errorCb, callbackContext, [xhr, textStatus, errorThrown]);
            dfd.rejectWith(callbackContext, [xhr, textStatus, errorThrown]);
            invokeCallback(completeCb, callbackContext, [xhr, textStatus]);
        }

        function buildSyntheticXhr(status, statusText, responseMsg) {
            return {
                readyState: status === 0 ? 0 : 4,
                status: status,
                statusText: statusText,
                responseText: responseMsg ? JSON.stringify({ status: status, responseMsg: responseMsg }) : '',
                responseJSON: responseMsg ? { status: status, responseMsg: responseMsg } : undefined,
                getResponseHeader: function () { return null; },
                getAllResponseHeaders: function () { return ''; }
            };
        }

        function dispatchAttempt(token, isRetry) {
            if (aborted) {
                rejectFinal(buildSyntheticXhr(0, 'abort', ''), 'abort', 'abort');
                return;
            }

            const attemptSettings = $.extend({}, settings);
            delete attemptSettings.success;
            delete attemptSettings.error;
            delete attemptSettings.complete;
            attemptSettings._skipAuthInterceptor = true;
            attemptSettings.headers = $.extend({}, settings.headers || {});
            attemptSettings.headers['Authorization'] = `Bearer ${token}`;
            if (!attemptSettings.headers['X-DeviceId']) {
                attemptSettings.headers['X-DeviceId'] = AuthHelper.getDeviceId();
            }

            activeXhr = originalAjax.call(jQueryContext, attemptSettings);
            syncFromXhr(activeXhr);

            activeXhr.done(function (data, textStatus, xhr) {
                resolveFinal(data, textStatus, xhr);
            });

            activeXhr.fail(function (xhr, textStatus, errorThrown) {
                if (aborted || textStatus === 'abort') {
                    rejectFinal(xhr, textStatus, errorThrown);
                    return;
                }

                if (xhr && xhr.status === 401 && !isRetry && AuthHelper.canRefresh()) {
                    AuthHelper.refreshAccessToken()
                        .then(function (newToken) {
                            dispatchAttempt(newToken, true);
                        })
                        .catch(function () {
                            AuthHelper.handleUnauthorized();
                            rejectFinal(xhr, textStatus, errorThrown);
                        });
                    return;
                }

                if (xhr && xhr.status === 401) {
                    AuthHelper.handleUnauthorized();
                }
                rejectFinal(xhr, textStatus, errorThrown);
            });
        }

        AuthHelper.ensureValidAccessToken()
            .then(function (token) {
                dispatchAttempt(token, false);
            })
            .catch(function () {
                if (aborted) {
                    rejectFinal(buildSyntheticXhr(0, 'abort', ''), 'abort', 'abort');
                    return;
                }
                AuthHelper.handleUnauthorized();
                rejectFinal(
                    buildSyntheticXhr(401, 'Unauthorized', 'Session expired or unauthorized.'),
                    'error',
                    'Unauthorized'
                );
            });

        return proxy;
    };
})();

// Global AJAX function
function ajaxRequest({
    url,
    method = 'GET',
    data = {},
    headers = {},
    contentType = 'application/json',
    processData = true,
    responseType = 'json',
    isQuery = false,
    onSuccess = () => { },
    onError = null,
    onComplete = () => { },
    showMessage = true,
    showErrorModal = true,
    confirmMessage = 'Are you sure you want to delete this item?'
}) {
    const upperMethod = method.toUpperCase();

    // If DELETE, show confirmation modal
    if (upperMethod === 'DELETE') {
        showConfirmDeleteModal(confirmMessage, () => {
            // Proceed with the AJAX request after confirmation
            executeAjaxRequest({
                url,
                method,
                data,
                headers,
                contentType,
                processData,
                responseType,
                isQuery,
                onSuccess,
                onError,
                hasCustomOnError: typeof onError === 'function',
                onComplete,
                showMessage,
                showErrorModal
            });
        });
        return; // Exit to wait for confirmation
    }

    // For non-DELETE requests, execute immediately
    executeAjaxRequest({
        url,
        method,
        data,
        headers,
        contentType,
        processData,
        responseType,
        isQuery,
        onSuccess,
        onError,
        hasCustomOnError: typeof onError === 'function',
        onComplete,
        showMessage,
        showErrorModal
    });
}

// Extracted AJAX execution logic to avoid duplication
function executeAjaxRequest({
    url,
    method,
    data,
    headers,
    contentType,
    processData,
    responseType,
    isQuery,
    onSuccess,
    onError,
    hasCustomOnError = false,
    onComplete,
    showMessage,
    showErrorModal = true
}) {
    const upperMethod = method.toUpperCase();

    // Append query parameters if isQuery is true AND method is GET or DELETE
    if (isQuery || data && (upperMethod === 'GET' || upperMethod === 'DELETE')) {
        const queryString = $.param(data);
        if (queryString) {
            url += (url.includes('?') ? '&' : '?') + queryString;
        }
        data = null; // Prevent sending data in body
    }

    // Detect and handle FormData
    let finalData = data;
    if (data instanceof FormData) {
        contentType = false;
        processData = false;
    } else if (contentType === 'application/json' && data && typeof data === 'object') {
        finalData = JSON.stringify(data);
    }

    // Automatically attach JWT token and DeviceId
    headers = $.extend({}, headers || {});
    const jwtToken = typeof AuthHelper !== 'undefined'
        ? AuthHelper.getAccessToken()
        : localStorage.getItem('jwtToken');
    if (jwtToken && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${jwtToken}`;
    }

    const deviceId = typeof AuthHelper !== 'undefined'
        ? AuthHelper.getDeviceId()
        : (localStorage.getItem('deviceId') || '');
    if (deviceId && !headers['X-DeviceId']) {
        headers['X-DeviceId'] = deviceId;
    }

    $.ajax({
        url,
        type: method,
        data: finalData,
        headers,
        contentType,
        processData,
        dataType: responseType,
        success: function (response, textStatus, xhr) {
            const statusCode = xhr.status;
            const successMsg = response?.responseMsg || "Operation completed successfully.";

            if (showMessage && upperMethod !== 'GET') {
                showNotification(successMsg, "success", statusCode);
            }

            onSuccess(response);
        },
        error: function (xhr, status, error) {
            const statusCode = xhr.status;
            let errorMsg = "An unexpected error occurred";

            try {
                if (xhr.responseJSON) {
                    const res = xhr.responseJSON;
                    // Check if ASP.NET ModelState / ProblemDetails validation errors exist
                    if (res.errors && typeof res.errors === 'object') {
                        const errorItems = [];
                        for (const field in res.errors) {
                            const errs = res.errors[field];
                            if (Array.isArray(errs)) {
                                errs.forEach(e => errorItems.push(e));
                            } else if (typeof errs === 'string') {
                                errorItems.push(errs);
                            }
                        }
                        if (errorItems.length > 0) {
                            errorMsg = errorItems.map(msg => `<div class="error-item">• ${msg}</div>`).join('');
                        } else {
                            errorMsg = res.title || "Validation error occurred.";
                        }
                    } else if (res.responseMsg) {
                        errorMsg = res.responseMsg;
                    } else if (res.message) {
                        errorMsg = res.message;
                    } else if (res.error) {
                        errorMsg = typeof res.error === 'string' ? res.error : JSON.stringify(res.error);
                    } else if (res.title) {
                        errorMsg = res.title;
                    } else {
                        errorMsg = typeof res === 'string' ? res : JSON.stringify(res);
                    }
                } else if (xhr.responseText) {
                    try {
                        const parsed = JSON.parse(xhr.responseText);
                        if (parsed.errors && typeof parsed.errors === 'object') {
                            const errorItems = [];
                            for (const field in parsed.errors) {
                                const errs = parsed.errors[field];
                                if (Array.isArray(errs)) {
                                    errs.forEach(e => errorItems.push(e));
                                } else if (typeof errs === 'string') {
                                    errorItems.push(errs);
                                }
                            }
                            errorMsg = errorItems.length > 0
                                ? errorItems.map(msg => `<div class="error-item">• ${msg}</div>`).join('')
                                : (parsed.title || "Validation error occurred.");
                            showNotification(errorMsg, "error");
                        } else {
                            errorMsg = parsed.responseMsg || parsed.message || parsed.error || parsed.title || xhr.responseText;
                        }
                    } catch {
                        errorMsg = xhr.responseText;
                    }
                } else if (error) {
                    errorMsg = error;
                }
            } catch {
                errorMsg = "Error parsing server response";
            }

            if (statusCode === 400) {
                showNotification(errorMsg, "error");
                return;
            }

            // Handle 401 Unauthorized (only reached if refresh failed or unavailable)
            if (statusCode === 401) {
                if (typeof AuthHelper !== 'undefined') {
                    AuthHelper.handleUnauthorized();
                } else {
                    showNotification("Session expired or unauthorized. Redirecting to login...", "warning");
                    localStorage.removeItem('jwtToken');
                    localStorage.removeItem('refreshToken');
                    localStorage.removeItem('accessTokenExpiresAt');
                    localStorage.removeItem('refreshTokenExpiresAt');
                    localStorage.removeItem('currentUser');
                    setTimeout(() => {
                        window.location.href = '/Account/Login';
                    }, 1200);
                }
                if (typeof onError === 'function') {
                    onError(xhr, status, error);
                }
                return;
            }

            if (showMessage && !hasCustomOnError) {
                showNotification(errorMsg, "error", statusCode);
            }
            if (hasCustomOnError && typeof onError === 'function') {
                onError(xhr, status, error);
            }
        },
        complete: function () {
            onComplete();
        }
    });
}
