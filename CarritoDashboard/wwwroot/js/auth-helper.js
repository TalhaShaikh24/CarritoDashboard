/**
 * Carrito Dashboard - Centralized Authentication, Token Lifecycle & Storekeeper Helper
 * Single source of truth for JWT AccessToken (60m), RefreshToken (90d), DeviceId, and Role checks.
 */
const AuthHelper = (function () {
    const STOREKEEPER_ROLE_ID = 2;
    const ACCESS_TOKEN_KEY = 'jwtToken';
    const REFRESH_TOKEN_KEY = 'refreshToken';
    const ACCESS_EXPIRES_AT_KEY = 'accessTokenExpiresAt';
    const REFRESH_EXPIRES_AT_KEY = 'refreshTokenExpiresAt';
    const CURRENT_USER_KEY = 'currentUser';
    const DEVICE_ID_KEY = 'deviceId';

    const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000;            // 60 minutes
    const REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
    const TOKEN_REFRESH_SKEW_MS = 60 * 1000;               // Refresh 60s before expiry

    let refreshInFlight = null;
    let isRedirectingToLogin = false;

    function getBaseApiUrl() {
        return (window.baseApiUrl || '').replace(/\/+$/, '');
    }

    function getDeviceId() {
        let deviceId = localStorage.getItem(DEVICE_ID_KEY);
        if (!deviceId) {
            if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
                deviceId = 'web-' + crypto.randomUUID();
            } else {
                deviceId = 'web-' + Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
            }
            localStorage.setItem(DEVICE_ID_KEY, deviceId);
        }
        return deviceId;
    }

    function parseJwtPayload(token) {
        if (!token || typeof token !== 'string') return null;
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        try {
            let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
            while (base64.length % 4) base64 += '=';
            const json = decodeURIComponent(atob(base64).split('').map(function (c) {
                return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
            }).join(''));
            return JSON.parse(json);
        } catch (e) {
            return null;
        }
    }

    function parseJwtExpMs(token) {
        const payload = parseJwtPayload(token);
        if (payload && typeof payload.exp === 'number') {
            return payload.exp * 1000;
        }
        return null;
    }

    function getAccessToken() {
        return localStorage.getItem(ACCESS_TOKEN_KEY);
    }

    function getRefreshToken() {
        return localStorage.getItem(REFRESH_TOKEN_KEY);
    }

    function getAccessTokenExpiresAt() {
        const stored = Number(localStorage.getItem(ACCESS_EXPIRES_AT_KEY));
        if (stored > 0) return stored;
        const token = getAccessToken();
        const expMs = parseJwtExpMs(token);
        if (expMs) {
            localStorage.setItem(ACCESS_EXPIRES_AT_KEY, String(expMs));
            return expMs;
        }
        return 0;
    }

    function getRefreshTokenExpiresAt() {
        const stored = Number(localStorage.getItem(REFRESH_EXPIRES_AT_KEY));
        return stored > 0 ? stored : 0;
    }

    function isAccessTokenExpired(skewMs) {
        const token = getAccessToken();
        if (!token) return true;
        const expiresAt = getAccessTokenExpiresAt();
        if (!expiresAt) return false;
        const buffer = typeof skewMs === 'number' ? skewMs : TOKEN_REFRESH_SKEW_MS;
        return (Date.now() + buffer) >= expiresAt;
    }

    function isRefreshTokenExpired() {
        const refreshToken = getRefreshToken();
        if (!refreshToken) return true;
        const expiresAt = getRefreshTokenExpiresAt();
        if (!expiresAt) return false;
        return Date.now() >= expiresAt;
    }

    function canRefresh() {
        return Boolean(getRefreshToken()) && !isRefreshTokenExpired();
    }

    function hasValidSession() {
        return !isAccessTokenExpired(0) || canRefresh();
    }

    function setAuthSession(options) {
        const opts = options || {};
        if (opts.token) {
            localStorage.setItem(ACCESS_TOKEN_KEY, opts.token);
            const expMs = parseJwtExpMs(opts.token) || (Date.now() + ACCESS_TOKEN_TTL_MS);
            localStorage.setItem(ACCESS_EXPIRES_AT_KEY, String(expMs));
        }
        if (opts.refreshToken) {
            localStorage.setItem(REFRESH_TOKEN_KEY, opts.refreshToken);
            localStorage.setItem(REFRESH_EXPIRES_AT_KEY, String(Date.now() + REFRESH_TOKEN_TTL_MS));
        }
        if (opts.user !== undefined) {
            setCurrentUser(opts.user);
        }
    }

    function clearAuthSession() {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        localStorage.removeItem(ACCESS_EXPIRES_AT_KEY);
        localStorage.removeItem(REFRESH_EXPIRES_AT_KEY);
        localStorage.removeItem(CURRENT_USER_KEY);
    }

    function redirectToLogin(delayMs) {
        if (isRedirectingToLogin) return;
        isRedirectingToLogin = true;
        const delay = typeof delayMs === 'number' ? delayMs : 0;
        if (delay > 0) {
            setTimeout(function () {
                window.location.replace('/Account/Login');
            }, delay);
        } else {
            window.location.replace('/Account/Login');
        }
    }

    function handleUnauthorized(message) {
        if (isRedirectingToLogin) return;
        clearAuthSession();
        if (typeof showNotification === 'function') {
            showNotification(message || 'Session expired or unauthorized. Redirecting to login...', 'warning');
        }
        redirectToLogin(1200);
    }

    // Deduplicated refresh: CarritoWebAPI rotates refresh tokens on a single-use basis,
    // so concurrent requests must share one in-flight /api/Auth/refresh call.
    function refreshAccessToken() {
        if (refreshInFlight) {
            return refreshInFlight;
        }

        const refreshToken = getRefreshToken();
        const apiUrl = getBaseApiUrl();
        if (!refreshToken || isRefreshTokenExpired() || !apiUrl || typeof $ === 'undefined') {
            return Promise.reject(new Error('No valid refresh token available.'));
        }

        refreshInFlight = new Promise(function (resolve, reject) {
            $.ajax({
                url: `${apiUrl}/api/Auth/refresh`,
                method: 'POST',
                contentType: 'application/json',
                data: JSON.stringify(refreshToken),
                headers: {
                    'X-DeviceId': getDeviceId()
                },
                _skipAuthInterceptor: true,
                success: function (res) {
                    const data = res && res.data;
                    const newToken = data && (data.token || data.Token);
                    const newRefreshToken = data && (data.refreshToken || data.RefreshToken);

                    if (res && res.status === 200 && newToken) {
                        setAuthSession({
                            token: newToken,
                            refreshToken: newRefreshToken || refreshToken
                        });
                        resolve(newToken);
                    } else {
                        clearAuthSession();
                        reject(new Error((res && res.responseMsg) || 'Failed to refresh session.'));
                    }
                },
                error: function (xhr) {
                    clearAuthSession();
                    reject(xhr);
                }
            });
        }).finally(function () {
            refreshInFlight = null;
        });

        return refreshInFlight;
    }

    function ensureValidAccessToken() {
        if (!isAccessTokenExpired(TOKEN_REFRESH_SKEW_MS)) {
            return Promise.resolve(getAccessToken());
        }
        if (canRefresh()) {
            return refreshAccessToken();
        }
        return Promise.reject(new Error('Authentication required.'));
    }

    function logout(options) {
        const opts = options || {};
        const refreshToken = getRefreshToken();
        const apiUrl = getBaseApiUrl();

        clearAuthSession();
        try {
            sessionStorage.clear();
        } catch (e) { }

        if (typeof showNotification === 'function' && opts.silent !== true) {
            showNotification('You have been logged out. Redirecting...', 'info');
        }

        const finishRedirect = function () {
            redirectToLogin(opts.silent ? 0 : 400);
        };

        if (refreshToken && apiUrl && typeof $ !== 'undefined') {
            $.ajax({
                url: `${apiUrl}/api/Auth/logout`,
                method: 'POST',
                contentType: 'application/json',
                data: JSON.stringify(refreshToken),
                headers: {
                    'X-DeviceId': getDeviceId()
                },
                timeout: 1500,
                _skipAuthInterceptor: true,
                complete: finishRedirect
            });
        } else {
            finishRedirect();
        }
    }

    function getCurrentUser() {
        try {
            const str = localStorage.getItem(CURRENT_USER_KEY);
            return str ? JSON.parse(str) : null;
        } catch (e) {
            console.error('Error parsing currentUser:', e);
            return null;
        }
    }

    function setCurrentUser(user) {
        if (!user) {
            localStorage.removeItem(CURRENT_USER_KEY);
        } else {
            localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
        }
    }

    function getNormalizedRoleName() {
        const u = getCurrentUser();
        if (!u || !u.roleName) return '';
        return String(u.roleName).replace(/[\s_-]+/g, '').toLowerCase();
    }

    function isStorekeeper() {
        const u = getCurrentUser();
        if (!u) return false;
        return Number(u.roleId) === STOREKEEPER_ROLE_ID || getNormalizedRoleName() === 'storekeeper';
    }

    function isStoreManager() {
        return getNormalizedRoleName() === 'storemanager';
    }

    function isStoreUser() {
        return isStorekeeper() || isStoreManager();
    }

    function getStorekeeperId() {
        const u = getCurrentUser();
        return (u && u.storekeeperId) ? u.storekeeperId : null;
    }

    function getStoreName() {
        const u = getCurrentUser();
        return (u && u.storeName) ? u.storeName : '';
    }

    function getUserId() {
        const u = getCurrentUser();
        return (u && u.userId) ? u.userId : null;
    }

    // Resolves storekeeperId and storeName from API if missing from localStorage
    function ensureStorekeeperDetails(onReady) {
        const u = getCurrentUser();
        if (!u || !isStoreUser()) return;

        if (u.storekeeperId) {
            if (typeof onReady === 'function') onReady(u);
            return;
        }

        if (window.baseApiUrl) {
            $.get(`${window.baseApiUrl}/api/Storekeeper`, { PageNumber: 1, PageSize: 100 }, function (res) {
                if (res && res.data && res.data.items) {
                    const match = res.data.items.find(s => s.userId === u.userId);
                    if (match) {
                        u.storekeeperId = match.id;
                        u.storeName = match.storeName;
                        setCurrentUser(u);

                        if (u.storeName) {
                            $('#headerStoreBadge').show();
                            $('#headerStoreName').text(u.storeName);
                        }

                        $(document).trigger('storekeeperReady', [u]);
                        if (typeof onReady === 'function') onReady(u);
                    }
                }
            });
        }
    }

    // Fetch storekeepers only for Admin; store users never need the storekeeper filter list
    function fetchStorekeepers() {
        if (isStoreUser() || !window.baseApiUrl || typeof $ === 'undefined') {
            return Promise.resolve([]);
        }
        return new Promise(resolve => {
            $.get(`${getBaseApiUrl()}/api/Storekeeper`, { PageNumber: 1, PageSize: 100 }, function (res) {
                if (res && res.status === 200 && res.data && res.data.items) {
                    resolve(res.data.items);
                } else {
                    resolve([]);
                }
            }).fail(() => resolve([]));
        });
    }

    // Populate #filterStorekeeper for Admin only; keep completely hidden for Storekeeper/StoreManager
    function populateStorekeeperFilter(selectSelector, storekeepers) {
        const skSelect = $(selectSelector || '#filterStorekeeper');
        if (!skSelect.length) return;

        skSelect.empty();

        if (isStoreUser()) {
            const skId = getStorekeeperId() || '';
            const skName = getStoreName() || 'My Store';
            skSelect.append(new Option(skName, skId, true, true));
            skSelect.hide();
            skSelect.next('.custom-select-wrapper, .custom-select-container').hide();
            return;
        }

        const list = Array.isArray(storekeepers) ? storekeepers : [];
        if (list.length === 0) {
            skSelect.append(new Option('No Storekeepers Found', ''));
        } else {
            list.forEach((sk, idx) => {
                const displayName = sk.storeName || sk.fullName || `Storekeeper #${sk.id}`;
                const isFirst = idx === 0;
                skSelect.append(new Option(displayName, sk.id, isFirst, isFirst));
            });
        }

        if (typeof $.fn.customSelect === 'function') {
            if (!skSelect.data('customSelect')) {
                skSelect.customSelect({ placeholder: 'Select Storekeeper', searchable: true, searchableThreshold: 0 });
            } else {
                skSelect.customSelect('refresh');
            }
        } else {
            skSelect.addClass('sk-filter-ready');
        }
    }

    // Enforces sidebar menu visibility and route access for Storekeepers and Store Managers
    function enforceAccessRestrictions() {
        const u = getCurrentUser();
        if (!u) return;

        // Populate basic profile in top header
        if (u.fullName) {
            $('#headerUserName').text(u.fullName);
            $('#headerAvatar').text(u.fullName.charAt(0).toUpperCase());
        }
        if (u.roleName) {
            $('#headerUserRole').text(u.roleName);
        }

        if (isStoreUser()) {
            $('body').removeClass('role-admin').addClass('role-storekeeper');

            if (u.storeName) {
                $('#headerStoreBadge').show();
                $('#headerStoreName').text(u.storeName);
            }

            // Route Guard: Allowed pages for Storekeepers & Store Managers
            const path = window.location.pathname.toLowerCase().replace(/\/$/, '') || '/';
            const allowedPaths = [
                '', '/', '/home', '/home/index',
                '/pos', '/pos/index',
                '/inventory', '/inventory/index',
                '/inventorycategory', '/inventorycategory/index',
                '/inventorybrand', '/inventorybrand/index',
                '/supplier', '/supplier/index',
                '/purchaseorder', '/purchaseorder/index',
                '/taxrate', '/taxrate/index',
                '/storeemployee', '/storeemployee/index',
                '/storerider', '/storerider/index',
                '/inventorytransaction', '/inventorytransaction/index',
                '/order', '/order/index'
            ];

            if (!allowedPaths.includes(path)) {
                sessionStorage.setItem('accessDeniedNotice', 'Storekeepers do not have access.');
                window.location.replace('/Home/Index');
                return;
            }

            ensureStorekeeperDetails();
        } else {
            $('body').removeClass('role-storekeeper').addClass('role-admin');
            const path = window.location.pathname.toLowerCase().replace(/\/$/, '') || '/';
            const storekeeperOnlyPaths = [
                '/pos', '/pos/index',
                '/storeemployee', '/storeemployee/index',
                '/storerider', '/storerider/index'
            ];
            if (storekeeperOnlyPaths.includes(path)) {
                sessionStorage.setItem('accessDeniedNotice', 'Only Storekeepers have access to this page.');
                window.location.replace('/Home/Index');
                return;
            }
        }

        // Show access denied notice if redirected
        const notice = sessionStorage.getItem('accessDeniedNotice');
        if (notice) {
            sessionStorage.removeItem('accessDeniedNotice');
            setTimeout(() => {
                if (typeof showNotification === 'function') {
                    showNotification(notice, 'warning');
                }
            }, 300);
        }
    }

    return {
        STOREKEEPER_ROLE_ID,
        ACCESS_TOKEN_TTL_MS,
        REFRESH_TOKEN_TTL_MS,
        getDeviceId,
        getAccessToken,
        getRefreshToken,
        isAccessTokenExpired,
        isRefreshTokenExpired,
        canRefresh,
        hasValidSession,
        setAuthSession,
        clearAuthSession,
        refreshAccessToken,
        ensureValidAccessToken,
        handleUnauthorized,
        logout,
        getCurrentUser,
        setCurrentUser,
        isStorekeeper,
        isStoreManager,
        isStoreUser,
        getStorekeeperId,
        getStoreName,
        getUserId,
        ensureStorekeeperDetails,
        fetchStorekeepers,
        populateStorekeeperFilter,
        enforceAccessRestrictions
    };
})();

// Attach globally
window.AuthHelper = AuthHelper;
window.isStorekeeper = AuthHelper.isStorekeeper;
window.isStoreManager = AuthHelper.isStoreManager;
window.isStoreUser = AuthHelper.isStoreUser;
window.getStorekeeperId = AuthHelper.getStorekeeperId;
window.getStoreName = AuthHelper.getStoreName;
