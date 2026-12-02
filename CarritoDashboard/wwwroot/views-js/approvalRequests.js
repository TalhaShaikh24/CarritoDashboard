/**
 * Approval Requests Module - Admin Review & Approval Workflow
 */
let approvalTable = null;
let selectedStatusFilter = '';

const ENTITY_TYPES = {
    1: 'Storekeeper',
    2: 'Rider'
};

const REQUEST_TYPES = {
    1: 'Signup',
    2: 'Profile Update'
};

const APPROVAL_STATUSES = {
    1: { text: 'Pending', badgeClass: 'status-badge pending' },
    2: { text: 'Approved', badgeClass: 'status-badge completed' },
    3: { text: 'Rejected', badgeClass: 'status-badge cancelled' }
};

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function safeParseJson(jsonStr) {
    if (!jsonStr || typeof jsonStr !== 'string') return null;
    try {
        return JSON.parse(jsonStr);
    } catch (e) {
        return null;
    }
}

function formatDateTime(val) {
    if (!val) return '-';
    const d = new Date(val);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function getCurrentReviewerId() {
    if (typeof AuthHelper !== 'undefined' && AuthHelper.getCurrentUser) {
        const u = AuthHelper.getCurrentUser();
        if (u) return Number(u.userId ?? u.id ?? u.adminId ?? 0) || 0;
    }
    return 0;
}

function resolveMediaUrl(path) {
    if (!path || typeof path !== 'string') return '';
    const trimmed = path.trim();
    if (!trimmed || trimmed.toLowerCase() === 'null') return '';
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
        return trimmed;
    }
    const cleanBase = String(baseApiUrl || '').replace(/\/+$/, '');
    const cleanPath = trimmed.replace(/^\/+/, '');
    return `${cleanBase}/${cleanPath}`;
}

function isPhotoKey(key) {
    return /filepaths?|storephotos|photos$/i.test(String(key || ''));
}

function extractSummary(row) {
    const data = safeParseJson(row.newData) || safeParseJson(row.oldData) || {};
    const name = data.fullName || data.FullName || data.storeName || data.StoreName || data.name || data.Name || '';
    const phone = data.phone || data.Phone || data.phoneNumber || data.PhoneNumber || '';
    const store = data.storeName || data.StoreName || '';

    if (name && store && name !== store) {
        return `${name} (${store})`;
    }
    if (name && phone) {
        return `${name} - ${phone}`;
    }
    return name || store || phone || (row.entityId ? `Entity #${row.entityId}` : 'New Request');
}

function formatFieldLabel(key) {
    return String(key)
        .replace(/FilePaths?$/i, '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, s => s.toUpperCase())
        .trim();
}

function isFormFileObject(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    return ('ContentType' in v || 'contentType' in v) && ('FileName' in v || 'fileName' in v || 'ContentDisposition' in v || 'contentDisposition' in v);
}

function isFormFileValue(val) {
    if (isFormFileObject(val)) return true;
    if (Array.isArray(val) && val.length > 0 && val.some(isFormFileObject)) return true;
    return false;
}

function formatStoreHoursHtml(hoursArr) {
    if (!Array.isArray(hoursArr) || hoursArr.length === 0) return '-';
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const items = hoursArr.map(h => {
        if (!h || typeof h !== 'object') return escapeHtml(String(h));
        const rawDay = h.dayOfWeek ?? h.DayOfWeek ?? h.day ?? h.Day ?? '';
        const dayLabel = (typeof rawDay === 'number' && dayNames[rawDay] !== undefined)
            ? dayNames[rawDay]
            : String(rawDay || 'Day');
        const isClosed = Boolean(h.isClosed ?? h.IsClosed ?? (h.isOpen === false || h.IsOpen === false));
        const openTime = h.openTime ?? h.OpenTime ?? h.startTime ?? h.StartTime ?? '';
        const closeTime = h.closeTime ?? h.CloseTime ?? h.endTime ?? h.EndTime ?? '';
        const timeText = isClosed ? 'Closed' : `${openTime || '-'} - ${closeTime || '-'}`;
        return `<div class="approval-hour-row"><span class="approval-hour-day">${escapeHtml(dayLabel)}</span><span class="approval-hour-time">${escapeHtml(timeText)}</span></div>`;
    }).join('');
    return `<div class="approval-hours-list">${items}</div>`;
}

function formatFieldValue(val) {
    if (val === null || val === undefined || val === '') return '-';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
}

function extractPhotosFromPayload(req) {
    const newObj = safeParseJson(req.newData) || {};
    const oldObj = safeParseJson(req.oldData) || {};
    const photos = [];

    Object.keys(newObj).forEach(key => {
        const val = newObj[key];
        if (!isPhotoKey(key) && !Array.isArray(val)) return;

        if (typeof val === 'string') {
            const url = resolveMediaUrl(val);
            if (url) {
                const oldVal = typeof oldObj[key] === 'string' ? resolveMediaUrl(oldObj[key]) : '';
                photos.push({
                    label: formatFieldLabel(key),
                    url: url,
                    fileName: `APR-${req.approvalRequestId}-${key}.jpg`,
                    isUpdated: Boolean(req.oldData && oldVal !== url)
                });
            }
        } else if (Array.isArray(val) && isPhotoKey(key)) {
            val.forEach((entry, idx) => {
                const rawPath = typeof entry === 'string'
                    ? entry
                    : (entry && (entry.photoFilePath || entry.PhotoFilePath || entry.filePath || entry.FilePath || entry.url || entry.Url || entry.path || entry.Path));
                const url = resolveMediaUrl(rawPath);
                if (url) {
                    photos.push({
                        label: `${formatFieldLabel(key)} #${idx + 1}`,
                        url: url,
                        fileName: `APR-${req.approvalRequestId}-${key}-${idx + 1}.jpg`,
                        isUpdated: Boolean(req.oldData)
                    });
                }
            });
        }
    });

    return photos;
}

function downloadApprovalPhoto(url, fileName) {
    if (!url) return;
    fetch(url)
        .then(res => {
            if (!res.ok) throw new Error('Download failed');
            return res.blob();
        })
        .then(blob => {
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = fileName || 'document.jpg';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        })
        .catch(() => {
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName || 'document.jpg';
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            a.remove();
        });
}

function buildPhotosGalleryHtml(req) {
    const photos = extractPhotosFromPayload(req);
    if (photos.length === 0) {
        return '';
    }

    const cardsHtml = photos.map(p => `
        <div class="approval-photo-card">
            <div class="approval-photo-header">
                <span class="approval-photo-label">${escapeHtml(p.label)}</span>
                ${p.isUpdated ? '<span class="approval-photo-badge">Updated</span>' : ''}
            </div>
            <a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" class="approval-photo-thumb-wrap" title="Click to view full size">
                <img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.label)}" class="approval-photo-img" onerror="this.classList.add('approval-hidden'); if(this.nextElementSibling) this.nextElementSibling.classList.remove('approval-hidden');">
                <div class="approval-photo-fallback approval-hidden">Image unavailable</div>
            </a>
            <div class="approval-photo-actions">
                <a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" class="approval-photo-btn">
                    <i data-lucide="external-link" class="approval-photo-btn-icon"></i>
                    <span>Preview</span>
                </a>
                <button type="button" class="approval-photo-btn approval-photo-download-btn" data-url="${escapeHtml(p.url)}" data-filename="${escapeHtml(p.fileName)}">
                    <i data-lucide="download" class="approval-photo-btn-icon"></i>
                    <span>Download</span>
                </button>
            </div>
        </div>
    `).join('');

    return `
        <div class="approval-photos-section">
            <div class="approval-section-title">Documents &amp; Photos</div>
            <div class="approval-photos-grid">${cardsHtml}</div>
        </div>
    `;
}

function buildPayloadTableHtml(req) {
    const newObj = safeParseJson(req.newData) || {};
    const oldObj = safeParseJson(req.oldData);
    const hiddenKeys = new Set(['password', 'passwordhash', 'salt']);
    const keys = Array.from(new Set([
        ...(oldObj ? Object.keys(oldObj) : []),
        ...Object.keys(newObj)
    ])).filter(k => {
        if (hiddenKeys.has(k.toLowerCase()) || isPhotoKey(k)) return false;
        if (isFormFileValue(newObj[k]) || (oldObj && isFormFileValue(oldObj[k]))) return false;
        return true;
    });

    if (keys.length === 0) {
        return '<p class="approval-muted-text">No text fields available.</p>';
    }

    const renderCell = (key, rawVal) => {
        if (/storehours|workinghours|openinghours/i.test(key) && Array.isArray(rawVal)) {
            return formatStoreHoursHtml(rawVal);
        }
        return escapeHtml(formatFieldValue(rawVal));
    };

    const rowsHtml = keys.map(k => {
        const oldValStr = oldObj ? formatFieldValue(oldObj[k]) : null;
        const newValStr = formatFieldValue(newObj[k]);
        const isChanged = oldObj && oldValStr !== newValStr && newValStr !== "-";
        if (oldObj) {
            return `
                <tr class="${isChanged ? 'approval-diff-changed' : ''}">
                    <th>${escapeHtml(formatFieldLabel(k))}</th>
                    <td>${renderCell(k, oldObj[k])}</td>
                    <td>${renderCell(k, newObj[k])}</td>
                </tr>
            `;
        }
        return `
            <tr>
                <th>${escapeHtml(formatFieldLabel(k))}</th>
                <td>${renderCell(k, newObj[k])}</td>
            </tr>
        `;
    }).join('');

    const headerHtml = oldObj
        ? '<tr><th>Field</th><th>Current Value</th><th>Requested Value</th></tr>'
        : '<tr><th>Field</th><th>Submitted Value</th></tr>';

    return `
        <div class="approval-diff-wrap">
            <table class="approval-diff-table">
                <thead>${headerHtml}</thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    `;
}

function initializeApprovalTable() {
    if ($.fn.DataTable.isDataTable('#approvalRequestsTable')) {
        $('#approvalRequestsTable').DataTable().destroy();
    }

    approvalTable = $('#approvalRequestsTable').DataTable({
        ajax: {
            url: `${baseApiUrl}/api/ApprovalRequest`,
            type: 'GET',
            data: function () {
                const params = {
                    PageNumber: 1,
                    PageSize: 500
                };
                const search = ($('#approvalSearch').val() || '').trim();
                const entityType = $('#filterEntityType').val();
                const requestType = $('#filterRequestType').val();
                if (search) params.Search = search;
                if (entityType) params.entityType = entityType;
                if (requestType) params.requestType = requestType;
                if (selectedStatusFilter) params.status = selectedStatusFilter;
                return params;
            },
            dataSrc: function (res) {
                if (res && res.status === 200 && res.data) {
                    return res.data.items || res.data || [];
                }
                return [];
            }
        },
        columns: [
            {
                data: 'approvalRequestId',
                render: function (d) {
                    return `<span class="approval-id-tag">#APR-${d}</span>`;
                }
            },
            {
                data: 'entityType',
                render: function (d, type, row) {
                    const label = ENTITY_TYPES[d] || `Entity ${d}`;
                    const idPart = row.entityId ? ` <span class="approval-muted-text">#${row.entityId}</span>` : '';
                    return `<span class="approval-entity-pill">${escapeHtml(label)}</span>${idPart}`;
                }
            },
            {
                data: 'requestType',
                render: function (d) {
                    return escapeHtml(REQUEST_TYPES[d] || `Type ${d}`);
                }
            },
            {
                data: null,
                render: function (data, type, row) {
                    return `<span class="approval-summary-text">${escapeHtml(extractSummary(row))}</span>`;
                }
            },
            {
                data: 'status',
                render: function (d) {
                    const st = APPROVAL_STATUSES[d] || { text: 'Unknown', badgeClass: 'status-badge' };
                    return `<span class="${st.badgeClass}">${st.text}</span>`;
                }
            },
            {
                data: 'createdAt',
                render: function (d) {
                    return formatDateTime(d);
                }
            },
            {
                data: 'reviewedByName',
                render: function (d) {
                    return escapeHtml(d || '-');
                }
            },
            {
                data: null,
                orderable: false,
                className: 'text-center',
                render: function (data, type, row) {
                    return `
                        <div class="action-btns">
                            <button type="button" class="action-btn view approval-btn-view" data-id="${row.approvalRequestId}" title="View Details">
                                <i data-lucide="eye" class="approval-action-icon"></i>
                            </button>
                        </div>
                    `;
                }
            }
        ],
        order: false,
        pageLength: 10,
        lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
        language: {
            emptyTable: 'No approval requests found',
            paginate: {
                previous: '<i class="fa fa-chevron-left"></i>',
                next: '<i class="fa fa-chevron-right"></i>'
            }
        },
        drawCallback: function () {
            if (window.lucide) lucide.createIcons();
        }
    });
}

function submitReviewAction(approvalRequestId, actionType, entityId, remarks) {
    const endpoint = actionType === 'approve' ? 'approve' : 'reject';
    const payload = {
        reviewedBy: getCurrentReviewerId(),
        remarks: (remarks || '').trim() || null,
        entityId: entityId || null
    };

    ajaxRequest({
        url: `${baseApiUrl}/api/ApprovalRequest/${approvalRequestId}/${endpoint}`,
        method: 'PUT',
        data: JSON.stringify(payload),
        contentType: 'application/json',
        showMessage: true,
        onSuccess: function (res) {
            if (res && res.status === 200) {
                closeModal('approvalDetailModal');
                if (approvalTable) {
                    approvalTable.ajax.reload(null, false);
                }
            }
        }
    });
}

function openApprovalDetailModal(approvalRequestId) {
    ajaxRequest({
        url: `${baseApiUrl}/api/ApprovalRequest/${approvalRequestId}`,
        method: 'GET',
        showMessage: false,
        onSuccess: function (res) {
            if (!res || res.status !== 200 || !res.data) {
                if (typeof showNotification === 'function') showNotification('Failed to load approval request details', 'error');
                return;
            }
            const req = res.data;
            const st = APPROVAL_STATUSES[req.status] || { text: 'Unknown', badgeClass: 'status-badge' };
            const isPending = Number(req.status) === 1;
            const entityLabel = ENTITY_TYPES[req.entityType] || `Entity ${req.entityType}`;
            const reqLabel = REQUEST_TYPES[req.requestType] || `Type ${req.requestType}`;

            const remarksBlock = isPending ? `
                <div class="approval-review-section">
                    <div class="form-group">
                        <label for="approvalRemarksInput">Review Remarks (optional for approve, required for reject)</label>
                        <textarea id="approvalRemarksInput" class="form-control approval-remarks-input" rows="2" placeholder="Add remarks for this decision..."></textarea>
                    </div>
                </div>
            ` : `
                <div class="approval-reviewed-banner">
                    <div><strong>Reviewed By:</strong> ${escapeHtml(req.reviewedByName || '-')}</div>
                    <div><strong>Updated At:</strong> ${escapeHtml(formatDateTime(req.updatedAt))}</div>
                    <div><strong>Remarks:</strong> ${escapeHtml(req.remarks || 'No remarks')}</div>
                </div>
            `;

            const bodyHtml = `
                <div class="approval-detail-container">
                    <div class="approval-meta-grid">
                        <div class="approval-meta-card">
                            <span class="approval-meta-label">Request</span>
                            <strong class="approval-meta-val">#APR-${req.approvalRequestId}</strong>
                        </div>
                        <div class="approval-meta-card">
                            <span class="approval-meta-label">Entity</span>
                            <strong class="approval-meta-val">${escapeHtml(entityLabel)}${req.entityId ? ` (#${req.entityId})` : ''}</strong>
                        </div>
                        <div class="approval-meta-card">
                            <span class="approval-meta-label">Type</span>
                            <strong class="approval-meta-val">${escapeHtml(reqLabel)}</strong>
                        </div>
                        <div class="approval-meta-card">
                            <span class="approval-meta-label">Status</span>
                            <div><span class="${st.badgeClass}">${st.text}</span></div>
                        </div>
                    </div>

                    ${buildPhotosGalleryHtml(req)}

                    <div class="approval-section-title">Submitted Information</div>
                    ${buildPayloadTableHtml(req)}
                    ${remarksBlock}
                </div>
            `;

            const footerHtml = isPending ? `
                <button type="button" class="btn-outline" id="btnCancelApprovalModal">Close</button>
                <div class="approval-footer-decision-group">
                    <button type="button" class="btn-outline approval-modal-reject-btn" id="btnModalRejectApproval">
                        Reject
                    </button>
                    <button type="button" class="btn-primary approval-modal-approve-btn" id="btnModalApproveApproval">
                        Approve
                    </button>
                </div>
            ` : `
                <button type="button" class="btn-outline" id="btnCancelApprovalModal">Close</button>
            `;

            $('#approvalModalTitle').text(`Approval Request #APR-${req.approvalRequestId}`);
            $('#approvalModalBody').html(bodyHtml);
            $('#approvalModalFooter').html(footerHtml);

            $('#btnCancelApprovalModal').off('click').on('click', function () {
                closeModal('approvalDetailModal');
            });

            if (isPending) {
                $('#btnModalApproveApproval').off('click').on('click', function () {
                    submitReviewAction(req.approvalRequestId, 'approve', req.entityId, $('#approvalRemarksInput').val());
                });
                $('#btnModalRejectApproval').off('click').on('click', function () {
                    const remarks = ($('#approvalRemarksInput').val() || '').trim();
                    if (!remarks) {
                        if (typeof showNotification === 'function') showNotification('Please enter remarks before rejecting.', 'warning');
                        $('#approvalRemarksInput').focus();
                        return;
                    }
                    submitReviewAction(req.approvalRequestId, 'reject', req.entityId, remarks);
                });
            }

            if (window.lucide) lucide.createIcons();
            openModal('approvalDetailModal');
        }
    });
}

$(document).ready(function () {
    initializeApprovalTable();

    $('#approvalSearch').on('input', function () {
        if (approvalTable) {
            approvalTable.search($(this).val()).draw();
        }
    });

    $('#approvalStatusTabs').on('click', '.filter-tab', function () {
        $('#approvalStatusTabs .filter-tab').removeClass('active');
        $(this).addClass('active');
        selectedStatusFilter = String($(this).data('status') ?? '');
        if (approvalTable) {
            approvalTable.ajax.reload();
        }
    });

    $('#filterEntityType, #filterRequestType').on('change', function () {
        if (approvalTable) {
            approvalTable.ajax.reload();
        }
    });

    $(document).on('click', '.approval-btn-view', function () {
        openApprovalDetailModal($(this).data('id'));
    });

    $(document).on('click', '.approval-photo-download-btn', function () {
        const url = $(this).data('url');
        const filename = $(this).data('filename');
        downloadApprovalPhoto(url, filename);
    });

    $('#btnCloseApprovalModal').on('click', function () {
        closeModal('approvalDetailModal');
    });

    $('#approvalDetailModal').on('click', function (e) {
        if (e.target === this) {
            closeModal('approvalDetailModal');
        }
    });
});
