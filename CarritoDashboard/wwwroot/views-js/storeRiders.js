let storeRidersTable;
let storeRidersCache = {};
let storekeepersCache = [];
let availableRidersCache = [];

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getActiveStorekeeperId() {
    if (AuthHelper.isStorekeeper()) {
        return AuthHelper.getStorekeeperId();
    }
    const val = $('#filterStorekeeper').val();
    return val || AuthHelper.getStorekeeperId() || null;
}

$(document).ready(() => {
    if (AuthHelper.isStorekeeper()) {
        const storeName = AuthHelper.getStoreName();
        if (storeName) {
            $('.page-subtitle').text(`Managing riders for ${storeName}`);
        }
    }

    $('#storeRiderSearch').on('input', function () {
        if (storeRidersTable) {
            storeRidersTable.search(this.value).draw();
        }
    });

    fetchAvailableRiders();

    fetchStorekeepers().then(() => {
        populateStorekeeperFilter();
        initializeDataTable();
    });

    $(document).on('storekeeperReady', function (e, skp) {
        if (skp && skp.storeName) {
            $('.page-subtitle').text(`Managing riders for ${skp.storeName}`);
        }
        populateStorekeeperFilter();
        if (storeRidersTable) {
            storeRidersTable.ajax.reload();
        }
    });

    $('#filterStorekeeper').on('change', function () {
        if (storeRidersTable) {
            storeRidersTable.ajax.reload();
        }
    });
});

function fetchAvailableRiders() {
    ajaxRequest({
        url: `${baseApiUrl}/api/Rider`,
        method: 'GET',
        data: { PageNumber: 1, PageSize: 200 },
        isQuery: true,
        showMessage: false,
        onSuccess: (res) => {
            if (res && res.status === 200 && res.data) {
                const items = res.data.items || res.data;
                availableRidersCache = Array.isArray(items) ? items : [];
            }
        }
    });
}

function fetchStorekeepers() {
    return new Promise(resolve => {
        let settled = false;
        ajaxRequest({
            url: `${baseApiUrl}/api/Storekeeper`,
            method: 'GET',
            data: { PageNumber: 1, PageSize: 100 },
            isQuery: true,
            showMessage: false,
            onSuccess: (res) => {
                settled = true;
                if (res && res.status === 200 && res.data && res.data.items) {
                    storekeepersCache = res.data.items;
                }
                resolve();
            },
            onComplete: () => {
                if (!settled) resolve();
            }
        });
    });
}

function populateStorekeeperFilter() {
    const skSelect = $('#filterStorekeeper');
    skSelect.empty();

    if (AuthHelper.isStorekeeper()) {
        const skId = getActiveStorekeeperId() || '';
        const skName = AuthHelper.getStoreName() || 'My Store';
        skSelect.append(new Option(skName, skId, true, true));
        skSelect.closest('.custom-select-container, select').hide();
    } else {
        if (storekeepersCache.length === 0) {
            skSelect.append(new Option('No Storekeepers Found', ''));
        } else {
            storekeepersCache.forEach((sk, idx) => {
                const displayName = sk.storeName || sk.fullName || `Storekeeper #${sk.id}`;
                const isFirst = idx === 0;
                const opt = new Option(displayName, sk.id, isFirst, isFirst);
                skSelect.append(opt);
            });
        }
        if (typeof $.fn.customSelect === 'function') {
            $(skSelect).customSelect({ placeholder: 'Select Storekeeper', searchable: true, searchableThreshold: 0 });
        }
    }
}

function initializeDataTable() {
    storeRidersTable = $('#storeRidersTable').DataTable({
        processing: true,
        serverSide: true,
        searching: true,
        ordering: false,
        autoWidth: false,
        pageLength: 10,
        ajax: function (data, callback) {
            const pageNumber = Math.floor(data.start / data.length) + 1;
            const pageSize = data.length;
            const searchValue = data.search?.value || $('#storeRiderSearch').val() || '';
            const storekeeperId = getActiveStorekeeperId();

            if (!storekeeperId) {
                callback({ draw: data.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
                return;
            }

            const params = {
                storekeeperId: storekeeperId,
                PageNumber: pageNumber,
                PageSize: pageSize,
                Search: searchValue
            };

            let cbCalled = false;
            ajaxRequest({
                url: `${baseApiUrl}/api/StoreRider`,
                method: 'GET',
                data: params,
                isQuery: true,
                showMessage: false,
                onSuccess: function (response) {
                    cbCalled = true;
                    if (response && response.status === 200 && response.data) {
                        storeRidersCache = {};
                        const items = response.data.items || [];
                        items.forEach(r => {
                            storeRidersCache[r.id] = r;
                        });
                        callback({
                            draw: data.draw,
                            recordsTotal: response.data.totalRecords || 0,
                            recordsFiltered: response.data.totalRecords || 0,
                            data: items
                        });
                    } else {
                        callback({ draw: data.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
                    }
                },
                onComplete: function () {
                    if (!cbCalled) callback({ draw: data.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
                }
            });
        },
        columns: [
            {
                data: 'fullName',
                render: function (data, type, row) {
                    const initials = (data || 'R').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                    const photo = row.profilePhotoFilePath
                        ? (row.profilePhotoFilePath.startsWith('http') ? row.profilePhotoFilePath : `${baseApiUrl}/${row.profilePhotoFilePath}`)
                        : null;

                    const avatarHtml = photo
                        ? `<img src="${photo}" alt="${escapeHtml(data)}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 1px solid #e2e8f0; flex-shrink: 0;">`
                        : `<div style="width: 36px; height: 36px; border-radius: 50%; background: #dcfce7; color: #16a34a; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; flex-shrink: 0;">${initials}</div>`;

                    return `
                        <div style="display: flex; align-items: center; gap: 10px; max-width: 240px;">
                            ${avatarHtml}
                            <div style="min-width: 0; overflow: hidden;">
                                <strong style="color: #0f172a; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(data)}">
                                    ${escapeHtml(data || 'N/A')}
                                </strong>
                                <small style="color: #64748b; display: block;">@${escapeHtml(row.username || '')}</small>
                            </div>
                        </div>
                    `;
                }
            },
            {
                data: 'phone',
                render: d => d ? `<span class="text-muted" style="font-weight: 500;">${escapeHtml(d)}</span>` : '<span style="color: #94a3b8;">-</span>'
            },
            {
                data: 'email',
                render: d => d ? `<span class="text-muted" style="max-width: 170px; display: inline-block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(d)}">${escapeHtml(d)}</span>` : '<span style="color: #94a3b8;">Not provided</span>'
            },
            {
                data: 'bikePlateNumber',
                render: function (data, type, row) {
                    const plate = data ? `<span class="badge" style="background: rgba(16, 185, 129, 0.08); color: #059669; font-weight: 600; padding: 4px 8px; border-radius: 6px; font-size: 12px; display: inline-block;">${escapeHtml(data)}</span>` : '<span style="color: #94a3b8;">-</span>';
                    const model = row.bikeModel ? `<small style="display: block; color: #64748b; margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 140px;" title="${escapeHtml(row.bikeModel)}">${escapeHtml(row.bikeModel)}</small>` : '';
                    return `<div>${plate}${model}</div>`;
                }
            },
            {
                data: 'drivingLicenseNo',
                render: d => d ? `<span style="color: #475569; font-weight: 500;">${escapeHtml(d)}</span>` : '<span style="color: #94a3b8;">-</span>'
            },
            {
                data: 'status',
                render: function (data) {
                    const active = (data === 1 || data === '1' || data === true);
                    return `<span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>`;
                }
            },
            {
                data: null,
                orderable: false,
                className: 'text-center',
                render: function (data, type, row) {
                    return `
                        <div class="action-btns">
                            <button type="button" class="action-btn view btn-view-rider" data-id="${row.id}" title="View Details">
                                <i style="width: 18px;" data-lucide="eye"></i>
                            </button>
                            <button type="button" class="action-btn btn-delete-rider" data-id="${row.id}" data-name="${escapeHtml(row.fullName || 'Rider')}" title="Remove from Store" style="color: #dc2626; background: rgba(220, 38, 38, 0.1);">
                                <i style="width: 18px;" data-lucide="trash-2"></i>
                            </button>
                        </div>
                    `;
                }
            }
        ],
        drawCallback: function () {
            if (window.lucide) {
                lucide.createIcons();
            }
        }
    });
}

// -----------------------------------------------------------------------------
// ASSIGN RIDER TO STORE
// -----------------------------------------------------------------------------
$('#btnAssignRider').on('click', function () {
    const storekeeperId = getActiveStorekeeperId();
    if (!storekeeperId) {
        showNotification("Please select or assign a storekeeper first.", "warning");
        return;
    }

    const assignedRiderIds = Object.values(storeRidersCache).map(sr => sr.riderId);
    const unassignedRiders = availableRidersCache.filter(r => !assignedRiderIds.includes(r.id));

    let optionsHtml = '';
    if (unassignedRiders.length === 0) {
        optionsHtml = '<option value="">No available riders found</option>';
    } else {
        optionsHtml = '<option value="">-- Choose a Rider --</option>' + unassignedRiders.map(r => {
            const label = `${r.fullName || 'Unnamed'} (${r.phone || 'No phone'}) - Bike: ${r.bikePlateNumber || 'No plate'}`;
            return `<option value="${r.id}">${escapeHtml(label)}</option>`;
        }).join('');
    }

    const formHtml = `
        <form id="frmAssignRider">
            <div class="form-group" style="margin-bottom: 16px;">
                <label>Select Rider</label>
                <select id="assignRiderSelect" class="form-control" data-search="true" style="width: 100%;" required>
                    ${optionsHtml}
                </select>
                <small style="color: #64748b; display: block; margin-top: 6px;">
                    Select an active delivery rider to assign to your store.
                </small>
            </div>

            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; font-size: 13px; color: #475569;">
                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
                    <i style="width: 16px; color: #0284c7;" data-lucide="info"></i>
                    <strong style="color: #0f172a;">How rider assignment works</strong>
                </div>
                Orders are assigned to your priority riders first when they are available. If none are free, the order will automatically be assigned to freelance riders.
            </div>
        </form>
    `;

    $.dynamicModal({
        title: "Add Rider to Store",
        bodyHtml: formHtml,
        buttons: [
            { text: "Cancel", class: "btn-outline", action: "close" },
            { text: "Add Rider", class: "btn-primary", action: "save" }
        ],
        onButtonClick: function (action) {
            if (action === "save") {
                submitAssignRider();
                return false;
            }
        }
    });
    if (typeof $.fn.customSelect === 'function') {
        $('#assignRiderSelect').customSelect({
            placeholder: '-- Choose a Rider --',
            searchable: true,
            searchableThreshold: 0
        });
    }
    if (window.lucide) lucide.createIcons();
});

function submitAssignRider() {
    const riderIdVal = $('#assignRiderSelect').val();
    if (!riderIdVal) {
        showNotification("Please select a rider to assign.", "error");
        $('#assignRiderSelect').focus();
        return;
    }

    const storekeeperId = getActiveStorekeeperId();
    if (!storekeeperId) {
        showNotification("Storekeeper is not identified.", "error");
        return;
    }

    const payload = {
        storekeeperId: parseInt(storekeeperId, 10),
        riderId: parseInt(riderIdVal, 10)
    };

    showNotification("Assigning rider to store...", "info");

    ajaxRequest({
        url: `${baseApiUrl}/api/StoreRider`,
        method: 'POST',
        data: payload,
        contentType: 'application/json',
        showMessage: true,
        onSuccess: (res) => {
            if (res && res.status === 200) {
                $.dynamicModal.close();
                if (storeRidersTable) {
                    storeRidersTable.ajax.reload(null, false);
                }
            } else {
                showNotification(res?.responseMsg || "Failed to assign rider.", "error");
            }
        }
    });
}

// -----------------------------------------------------------------------------
// VIEW RIDER DETAILS
// -----------------------------------------------------------------------------
$(document).on('click', '.btn-view-rider', function () {
    const id = $(this).data('id');
    const rider = storeRidersCache[id];
    if (!rider) return;

    const active = (rider.status === 1 || rider.status === '1' || rider.status === true);
    const dateFormatted = rider.createdAt ? new Date(rider.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-';
    const initials = (rider.fullName || 'R').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

    const photo = rider.profilePhotoFilePath
        ? (rider.profilePhotoFilePath.startsWith('http') ? rider.profilePhotoFilePath : `${baseApiUrl}/${rider.profilePhotoFilePath}`)
        : null;

    const avatarHtml = photo
        ? `<img src="${photo}" alt="${escapeHtml(rider.fullName)}" style="width: 56px; height: 56px; border-radius: 50%; object-fit: cover; border: 2px solid #e2e8f0; flex-shrink: 0;">`
        : `<div style="width: 56px; height: 56px; border-radius: 50%; background: #16a34a; color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 20px; flex-shrink: 0;">${initials}</div>`;

    function renderDocThumb(path, label) {
        if (!path) return `<div style="color:#94a3b8; font-size:12px;">No ${label}</div>`;
        const fullUrl = path.startsWith('http') ? path : `${baseApiUrl}/${path}`;
        return `
            <div>
                <span style="font-size: 11px; color: #64748b; display: block; margin-bottom: 3px;">${label}</span>
                <a href="${fullUrl}" target="_blank" style="display: block; border-radius: 6px; overflow: hidden; border: 1px solid #cbd5e1;">
                    <img src="${fullUrl}" alt="${label}" style="width: 100%; height: 75px; object-fit: cover; display: block;">
                </a>
            </div>
        `;
    }

    const detailsHtml = `
        <div style="padding: 10px 0;">
            <div style="display: flex; align-items: center; gap: 14px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; margin-bottom: 20px;">
                ${avatarHtml}
                <div style="flex: 1; min-width: 0;">
                    <h3 style="margin: 0 0 4px; color: #0f172a; font-size: 18px; word-break: break-all;">${escapeHtml(rider.fullName || 'N/A')}</h3>
                    <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                        <span class="badge" style="background: rgba(16, 185, 129, 0.1); color: #059669; font-weight: 600; padding: 3px 8px; border-radius: 4px; font-size: 12px;">Rider #${rider.riderId}</span>
                        <span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>
                    </div>
                </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: 13px; margin-bottom: 18px;">
                <div style="background: #ffffff; padding: 10px 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 11px; margin-bottom: 2px;">Phone Number</span>
                    <strong style="color: #0f172a;">${escapeHtml(rider.phone || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 10px 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 11px; margin-bottom: 2px;">Email Address</span>
                    <strong style="color: #0f172a; word-break: break-all;">${escapeHtml(rider.email || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 10px 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 11px; margin-bottom: 2px;">CNIC / NIC No</span>
                    <strong style="color: #0f172a;">${escapeHtml(rider.nic || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 10px 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 11px; margin-bottom: 2px;">Driving License</span>
                    <strong style="color: #0f172a;">${escapeHtml(rider.drivingLicenseNo || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 10px 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 11px; margin-bottom: 2px;">Bike Plate</span>
                    <strong style="color: #059669;">${escapeHtml(rider.bikePlateNumber || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 10px 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 11px; margin-bottom: 2px;">Bike Model</span>
                    <strong style="color: #0f172a;">${escapeHtml(rider.bikeModel || '-')}</strong>
                </div>
            </div>

            <div style="margin-bottom: 14px;">
                <h4 style="font-size: 13px; color: #475569; margin: 0 0 8px;">Documents & Photos</h4>
                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;">
                    ${renderDocThumb(rider.bikePhotoFilePath, 'Bike Photo')}
                    ${renderDocThumb(rider.licenseFrontPhotoFilePath, 'License Front')}
                    ${renderDocThumb(rider.nicFrontPhotoFilePath, 'NIC Front')}
                    ${renderDocThumb(rider.nicBackPhotoFilePath, 'NIC Back')}
                </div>
            </div>

            <div style="display: flex; justify-content: space-between; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px;">
                <span>Assigned to Store: <strong>#STORE-${rider.storekeeperId}</strong></span>
                <span>Assigned Date: <strong>${dateFormatted}</strong></span>
            </div>
        </div>
    `;

    $.dynamicModal({
        title: `Store Rider - ${escapeHtml(rider.fullName || '')}`,
        bodyHtml: detailsHtml,
        buttons: [
            { text: "Close", class: "btn-outline", action: "close" }
        ]
    });
});

// -----------------------------------------------------------------------------
// REMOVE RIDER FROM STORE
// -----------------------------------------------------------------------------
$(document).on('click', '.btn-delete-rider', function () {
    const storeRiderId = $(this).data('id');
    const riderName = $(this).data('name') || 'this rider';

    showNotification(`Removing ${riderName} from store...`, "info");

    ajaxRequest({
        url: `${baseApiUrl}/api/StoreRider/${storeRiderId}`,
        method: 'DELETE',
        confirmMessage: `Are you sure you want to remove "${riderName}" from this store? The rider will no longer receive orders from this store.`,
        showMessage: true,
        onSuccess: (res) => {
            if (res && res.status === 200) {
                if (storeRidersTable) {
                    storeRidersTable.ajax.reload(null, false);
                }
            } else {
                showNotification(res?.responseMsg || "Failed to remove rider.", "error");
            }
        }
    });
});
