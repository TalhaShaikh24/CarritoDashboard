let storekeepersTable;
let storekeeperDetailsCache = {};

// Store files from uploader plugin
let selectedFiles = {
    newStorekeeper: {},
    editStorekeeper: {}
};

$(document).ready(() => {

    $('#storekeeperSearch').on('input', function () {
        storekeepersTable.search(this.value).draw();
    });

    initializeDataTable();
});


function initializeDataTable() {
    storekeepersTable = $('#storekeepersTable').DataTable({
        processing: true,
        serverSide: true,
        searching: true,
        ordering: false,
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100],
        language: {
            processing: '<div class="spinner-border text-primary" role="status"><span class="sr-only">Loading...</span></div>',
            emptyTable: "No storekeepers found",
            zeroRecords: "No matching storekeepers found",
            info: "Page <strong>_PAGE_</strong> of <strong>_PAGES_</strong>",
            paginate: {
                previous: '<i class="fa fa-chevron-left"></i>',
                next: '<i class="fa fa-chevron-right"></i>'
            }
        },

        ajax: function (data, callback, settings) {

            const pageSize = data.length;
            const pageNumber = (data.start / data.length) + 1;
            const searchValue = data.search.value;

            $.ajax({
                url: baseApiUrl + '/api/Storekeeper',
                type: 'GET',
                data: {
                    PageNumber: pageNumber,
                    PageSize: pageSize,
                    Search: searchValue
                },
                success: function (response) {
                    if (response.status === 200) {
                        callback({
                            draw: data.draw,
                            recordsTotal: response.data.totalRecords,
                            recordsFiltered: response.data.totalRecords,
                            data: response.data.items
                        });
                    } else {
                        callback({
                            draw: data.draw,
                            recordsTotal: 0,
                            recordsFiltered: 0,
                            data: []
                        });
                    }
                },
                error: function () {
                    callback({
                        draw: data.draw,
                        recordsTotal: 0,
                        recordsFiltered: 0,
                        data: []
                    });
                }
            });
        },
        columns: [
            { data: 'storeName', render: d => `<strong>${d || 'N/A'}</strong>` },
            {
                data: 'fullName',
                render: d => `<span class="text-muted">${d || 'N/A'}</span>`
            },
            {
                data: 'phone',
                render: d => `<span class="text-muted">${d || 'N/A'}</span>`
            },
            {
                data: 'city',
                render: d => `<span class="text-muted">${d || 'N/A'}</span>`
            },
            {
                data: 'isActive',
                render: function (data) {
                    const isActive = data === 1;
                    return `<span class="status-badge ${isActive ? 'active' : 'inactive'}">${isActive ? 'Active' : 'Inactive'}</span>`;
                }
            },
            {
                data: null,
                orderable: false,
                className: 'text-center',
                render: function (data, type, row) {
                    const isActive = row.isActive === 1 || row.isActive === true;
                    return renderActionDropdown([
                        {
                            label: 'View Details',
                            icon: 'eye',
                            className: 'js-storekeeper-view',
                            attrs: { 'data-id': row.userId, 'data-storekeeperId': row.id }
                        },
                        {
                            label: 'Update Commission %',
                            icon: 'percent',
                            className: 'js-storekeeper-commission',
                            attrs: {
                                'data-storekeeperId': row.id,
                                'data-commission': row.platformCommissionPercentage ?? 0,
                                'data-name': row.storeName || row.fullName || ''
                            }
                        },
                        {
                            label: isActive ? 'Deactivate' : 'Activate',
                            icon: isActive ? 'user-x' : 'user-check',
                            className: 'js-storekeeper-toggle-active',
                            danger: isActive,
                            attrs: { 'data-storekeeperId': row.id, 'data-active': isActive ? '1' : '0' }
                        }
                    ]);
                }
            }
        ],

        drawCallback: function () {
            lucide?.createIcons();
        }
    });
}

function getStorekeeperDetails(storekeeperId, forceRefresh = false) {
    if (!forceRefresh && storekeeperDetailsCache[storekeeperId]) {
        return Promise.resolve(storekeeperDetailsCache[storekeeperId]);
    }

    return new Promise((resolve, reject) => {
        let settled = false;
        ajaxRequest({
            url: `${baseApiUrl}/api/Storekeeper/${storekeeperId}`,
            method: 'GET',
            showMessage: false,
            onSuccess: (response) => {
                settled = true;
                if (response.status === 200 && response.data) {
                    storekeeperDetailsCache[storekeeperId] = response.data;
                    resolve(response.data);
                } else {
                    reject();
                    showNotification("Failed to load storekeeper details", "error");
                }
            },
            onComplete: () => {
                if (!settled) reject();
            }
        });
    });
}

function editStorekeeper(storekeeperId) {
    getStorekeeperDetails(storekeeperId, true).then(sk => {
        selectedFiles.editStorekeeper = {};

        const photoUrl = path => path ? `${baseApiUrl}/${path}` : null;

        const editFormHtml = `
                <form id="frmEditStorekeeper">
                    <div class="form-group"><label>Full Name</label><input type="text" id="editSkFullName" value="${sk.fullName || ''}" required placeholder="Enter Full Name"></div>
                    <div class="form-group"><label>Phone</label><input type="tel" id="editSkPhone" value="${sk.phone || ''}" disabled></div>
                    <div class="form-group"><label>Email</label><input type="email" id="editSkEmail" value="${sk.email || ''}" placeholder="Enter Email"></div>
                    
                    <hr style="margin:20px 0;">
                    
                    <div class="form-group"><label>Store Name</label><input type="text" id="editSkStoreName" value="${sk.storeName || ''}" required placeholder="Enter Store Name"></div>
                    <div class="form-group"><label>NIC Number</label><input type="text" id="editSkNIC" value="${sk.nic || ''}" required placeholder="Enter NIC Number"></div>
                    <div class="form-group"><label>Address</label><textarea id="editSkAddress" rows="2" required placeholder="Enter Address">${sk.address || ''}</textarea></div>
                    <div class="form-row">
                        <div class="form-group"><label>State</label><input type="text" id="editSkState" value="${sk.state || ''}" required placeholder="Enter State"></div>
                        <div class="form-group"><label>City</label><input type="text" id="editSkCity" value="${sk.city || ''}" required placeholder="Enter City"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Zip Code</label><input type="text" id="editSkZipCode" value="${sk.zipCode || ''}" placeholder="Enter Zip Code"></div>
                        <div class="form-group"><label>Status</label>
                            <select id="editSkStatus">
                                <option value="1" ${sk.status === 1 ? 'selected' : ''}>Active</option>
                                <option value="0" ${sk.status === 0 ? 'selected' : ''}>Inactive</option>
                            </select>
                        </div>
                    </div>

                    <hr style="margin:20px 0;">

                    <div class="form-group">
                        <label>Profile Photo</label>
                        <input type="file" id="editSkProfilePhoto" accept="image/*">
                        <small>Leave empty to keep current</small>
                    </div>
                    <div class="form-group">
                        <label>NIC Front</label>
                        <input type="file" id="editSkNICFront" accept="image/*">
                    </div>
                    <div class="form-group">
                        <label>NIC Back</label>
                        <input type="file" id="editSkNICBack" accept="image/*">
                    </div>
                    <div class="form-group">
                        <label>Additional Store Photos</label>
                        <input type="file" id="editSkStorePhotos" accept="image/*" multiple>
                        <small>Uploaded photos will be added (existing remain)</small>
                    </div>
                </form>
            `;

        $.dynamicModal({
            title: "Edit Storekeeper",
            bodyHtml: editFormHtml,
            buttons: [
                { text: "Cancel", class: "btn-outline", action: "close" },
                { text: "Update Storekeeper", class: "btn-primary", action: "save" }
            ],
            onButtonClick: function (action) {
                if (action === "save") {
                    updateStorekeeper(storekeeperId);
                    return true;
                }
            }
        });

        initUploader('#editSkProfilePhoto', 'editStorekeeper', 'profile', photoUrl(sk.profilePhotoFilePath));
        initUploader('#editSkNICFront', 'editStorekeeper', 'nicFront', photoUrl(sk.nicFrontPhotoFilePath));
        initUploader('#editSkNICBack', 'editStorekeeper', 'nicBack', photoUrl(sk.nicBackPhotoFilePath));
        initUploader('#editSkStorePhotos', 'editStorekeeper', 'storePhotos'); // multiple allowed
    });
}

function sanitizePhone(raw) {
    if (!raw) return '';
    let phone = raw.replace(/[\s-]/g, '');
    if (phone.startsWith('+92')) {
        phone = '0' + phone.substring(3);
    } else if (phone.startsWith('92') && phone.length === 12) {
        phone = '0' + phone.substring(2);
    }
    return phone;
}

function sanitizeNIC(raw) {
    if (!raw) return '';
    let nic = raw.trim();
    const digitsOnly = nic.replace(/\D/g, '');
    if (digitsOnly.length === 13 && !nic.includes('-')) {
        nic = `${digitsOnly.substring(0, 5)}-${digitsOnly.substring(5, 12)}-${digitsOnly.substring(12, 13)}`;
    }
    return nic;
}

function updateStorekeeper(storekeeperId) {
    const formData = new FormData();

    const fullName = $('#editSkFullName').val().trim();
    const storeName = $('#editSkStoreName').val().trim();
    const nic = sanitizeNIC($('#editSkNIC').val().trim());

    if (!fullName || !storeName) {
        showNotification("Full Name and Store Name are required", "error");
        return;
    }

    if (nic && !/^\d{5}-\d{7}-\d{1}$/.test(nic)) {
        showNotification("Invalid CNIC. Format: 12345-1234567-1", "error");
        return;
    }

    formData.append('FullName', fullName);
    formData.append('Email', $('#editSkEmail').val().trim() || '');
    formData.append('IsActive', $('#editSkStatus').val() === '1');
    formData.append('StoreName', storeName);
    formData.append('NIC', nic);
    formData.append('Address', $('#editSkAddress').val().trim());
    formData.append('State', $('#editSkState').val().trim());
    formData.append('City', $('#editSkCity').val().trim());
    formData.append('ZipCode', $('#editSkZipCode').val().trim());
    formData.append('Status', $('#editSkStatus').val());

    const files = selectedFiles.editStorekeeper;

    if (files.profile) formData.append('ProfilePhoto', files.profile);
    if (files.nicFront) formData.append('NICFrontPhoto', files.nicFront);
    if (files.nicBack) formData.append('NICBackPhoto', files.nicBack);
    const editStorePhotosList = Array.isArray(files.storePhotos)
        ? files.storePhotos
        : (files.storePhotos ? [files.storePhotos] : []);

    if (editStorePhotosList.length) {
        editStorePhotosList.forEach(file => formData.append('StorePhotos', file));
    }

    showNotification("Updating storekeeper...", "info");

    ajaxRequest({
        url: `${baseApiUrl}/api/Storekeeper/${storekeeperId}/update`,
        method: 'PUT',
        data: formData,
        processData: false,
        contentType: false,
        showMessage: true,
        onSuccess: (response) => {
            if (response.status === 200 || response.statusCode === 200) {
                $.dynamicModal.close();
                delete storekeeperDetailsCache[storekeeperId];
                storekeepersTable.ajax.reload(null, false);
            }
        }
    });
}

function openStorekeeperCommissionModal(storekeeperId, currentCommission, storeName) {
    const safeVal = Number(currentCommission ?? 0);
    const bodyHtml = `
        <form id="frmStorekeeperCommission">
            <div class="form-group">
                <label for="skCommissionInput">Storekeeper Commission (%)</label>
                <input type="number" id="skCommissionInput" class="form-control" value="${isNaN(safeVal) ? 0 : safeVal}" min="0" max="100" step="0.01" placeholder="e.g. 10" required>
            </div>
        </form>
    `;

    $.dynamicModal({
        title: `Update Commission %${storeName ? ` - ${storeName}` : ''}`,
        bodyHtml: bodyHtml,
        buttons: [
            { text: "Cancel", class: "btn-outline", action: "close" },
            {
                text: "Save Commission",
                class: "btn-primary",
                onClick: () => {
                    const raw = $('#skCommissionInput').val();
                    const pct = parseFloat(raw);
                    if (raw === '' || isNaN(pct) || pct < 0 || pct > 100) {
                        showNotification("Please enter a valid commission percentage between 0 and 100.", "error");
                        return false;
                    }

                    const formData = new FormData();
                    formData.append('PlatformCommissionPercentage', String(pct));

                    ajaxRequest({
                        url: `${baseApiUrl}/api/Storekeeper/${storekeeperId}/update`,
                        method: 'PUT',
                        data: formData,
                        processData: false,
                        contentType: false,
                        showMessage: true,
                        onSuccess: (response) => {
                            if (response && (response.status === 200 || response.statusCode === 200)) {
                                $.dynamicModal.close();
                                delete storekeeperDetailsCache[storekeeperId];
                                storekeepersTable.ajax.reload(null, false);
                            }
                        }
                    });
                    return false;
                }
            }
        ]
    });
}

function toggleStorekeeperActive(storekeeperId, nextIsActive) {
    const formData = new FormData();
    formData.append('IsActive', String(nextIsActive));

    ajaxRequest({
        url: `${baseApiUrl}/api/Storekeeper/${storekeeperId}/update`,
        method: 'PUT',
        data: formData,
        processData: false,
        contentType: false,
        showMessage: true,
        onSuccess: (response) => {
            if (response && (response.status === 200 || response.statusCode === 200)) {
                delete storekeeperDetailsCache[storekeeperId];
                storekeepersTable.ajax.reload(null, false);
            }
        }
    });
}

// Event Listeners
$(document).on('click', '.action-btn.view[data-type="storekeeper"], .js-storekeeper-view', function () {
    const storekeeperId = $(this).data('storekeeperid');

    getStorekeeperDetails(storekeeperId).then(sk => {
        const photoUrl = p => p ? (p.startsWith('http') ? p : `${baseApiUrl}/${p}`) : null;
        const active = sk.status === 1 || sk.status === true;
        const initials = (sk.storeName || sk.fullName || 'S').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
        const esc = str => str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') : '';
        const dateFormatted = sk.createdAt ? new Date(sk.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-';
        const updatedFormatted = sk.updatedAt ? new Date(sk.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Never';
        const avatarSrc = photoUrl(sk.profilePhotoFilePath);

        const avatarHtml = avatarSrc
            ? `<img src="${avatarSrc}" alt="${esc(sk.storeName)}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover; border: 2px solid #e2e8f0; flex-shrink: 0;">`
            : `<div style="width: 50px; height: 50px; border-radius: 50%; background: #0284c7; color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex-shrink: 0;">${initials}</div>`;

        let storePhotosHtml = '<p style="color: #64748b; font-size: 13px; margin: 0;">No store photos available.</p>';
        if (sk.storePhotos?.length) {
            storePhotosHtml = `
                <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
                    ${sk.storePhotos.map((p, i) => `
                        <div>
                            <span style="font-size: 11px; color: #64748b; display: block; margin-bottom: 3px;">Store Photo ${i + 1}</span>
                            <a href="${photoUrl(p.photoFilePath)}" target="_blank" style="display: block; border-radius: 6px; overflow: hidden; border: 1px solid #cbd5e1;">
                                <img src="${photoUrl(p.photoFilePath)}" alt="Store Photo ${i + 1}" style="width: 100%; height: 75px; object-fit: cover; display: block;">
                            </a>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        const detailsHtml = `
            <div style="padding: 10px 0;">
                <div style="display: flex; align-items: center; gap: 14px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; margin-bottom: 20px;">
                    ${avatarHtml}
                    <div style="flex: 1; min-width: 0;">
                        <h3 style="margin: 0 0 4px; color: #0f172a; font-size: 18px; word-break: break-all;">${esc(sk.storeName) || 'N/A'}</h3>
                        <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                            <span class="badge" style="background: rgba(2, 132, 199, 0.1); color: #0284c7; font-weight: 600; padding: 3px 8px; border-radius: 4px; font-size: 12px;">Owner: ${esc(sk.fullName) || 'N/A'}</span>
                            <span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>
                        </div>
                    </div>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 13px; margin-bottom: 18px;">
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Owner Name</span>
                        <strong style="color: #0f172a;">${esc(sk.fullName) || '-'}</strong>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Phone Number</span>
                        <strong style="color: #0f172a;">${esc(sk.phone) || '-'}</strong>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Email Address</span>
                        <strong style="color: #0f172a; word-break: break-all;">${esc(sk.email) || 'Not provided'}</strong>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">CNIC / NIC No</span>
                        <strong style="color: #0f172a;">${esc(sk.nic) || '-'}</strong>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Location</span>
                        <strong style="color: #0284c7;">${esc(sk.city) || ''}${sk.state ? `, ${esc(sk.state)}` : ''}</strong>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Address</span>
                        <span style="color: #334155;">${esc(sk.address) || '-'}</span>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Storekeeper Commission (%)</span>
                        <strong style="color: #173E32;">${Number(sk.platformCommissionPercentage ?? 0)}%</strong>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Created Date</span>
                        <span style="color: #334155;">${dateFormatted}</span>
                    </div>
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                        <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Last Updated</span>
                        <span style="color: #334155;">${updatedFormatted}</span>
                    </div>
                </div>

                <div>
                    <h4 style="font-size: 13px; color: #475569; margin: 0 0 8px;">Store Photos</h4>
                    ${storePhotosHtml}
                </div>
            </div>
        `;

        $.dynamicModal({
            title: `Storekeeper Details - #${sk.id || storekeeperId}`,
            bodyHtml: detailsHtml,
            buttons: [{ text: "Close", class: "btn-outline", action: "close" }]
        });

        lucide?.createIcons();
    });
});

$(document).on('click', '.action-btn.edit[data-type="storekeeper"], .js-storekeeper-edit', function () {
    debugger
    editStorekeeper($(this).data('storekeeperid'));
});

$(document).on('click', '.js-storekeeper-commission', function () {
    const storekeeperId = $(this).data('storekeeperid');
    const currentCommission = $(this).data('commission');
    const storeName = $(this).data('name');
    openStorekeeperCommissionModal(storekeeperId, currentCommission, storeName);
});

$(document).on('click', '.js-storekeeper-toggle-active', function () {
    const storekeeperId = $(this).data('storekeeperid');
    const nextIsActive = String($(this).data('active')) !== '1';
    confirmStatusToggle('storekeeper', nextIsActive, () => toggleStorekeeperActive(storekeeperId, nextIsActive));
});

// Auto-format CNIC input (12345-1234567-1)
$(document).on('input', '#skNIC, #editSkNIC', function () {
    let val = $(this).val().replace(/\D/g, '').substring(0, 13);
    if (val.length > 12) {
        val = val.substring(0, 5) + '-' + val.substring(5, 12) + '-' + val.substring(12);
    } else if (val.length > 5) {
        val = val.substring(0, 5) + '-' + val.substring(5);
    }
    $(this).val(val);
});

// Auto-format Phone input (03001234567)
$(document).on('input', '#skPhone, #editSkPhone', function () {
    let val = $(this).val().trim();
    if (val.startsWith('+92')) {
        val = '0' + val.substring(3);
    } else if (val.startsWith('92') && val.length > 2) {
        val = '0' + val.substring(2);
    }
    val = val.replace(/\D/g, '').substring(0, 11);
    $(this).val(val);
});