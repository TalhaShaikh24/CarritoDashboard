let ridersTable;
let riderDetailsCache = {};

// Store files from uploader plugin
let selectedFiles = {
    newRider: {},
    editRider: {}
};

$(document).ready(() => {

    $('#riderSearch').on('input', function () {
        ridersTable.search(this.value).draw();
    });

    function initializeDataTable() {
        ridersTable = $('#ridersTable').DataTable({
            ajax: {
                url: baseApiUrl + '/api/Rider',
                type: 'GET',
                dataSrc: function (response) {
                    if (response.status === 200 && response.data && response.data.items) {
                        return response.data.items;
                    }
                    showNotification(response.responseMsg || "Failed to load riders", "error");
                    return [];
                },
                error: function (xhr) {
                    handleAjaxError(xhr, "Failed to load riders");
                }
            },
            columns: [
                {
                    data: 'fullName',
                    render: function (data) {
                        return `<span style="font-weight:500">${data || 'N/A'}</span>`;
                    }
                },
                {
                    data: 'phone',
                    render: function (data) {
                        return `<span class="text-muted">${data || 'N/A'}</span>`;
                    }
                },
                {
                    data: 'email',
                    render: function (data) {
                        return `<span class="text-muted">${data || 'N/A'}</span>`;
                    }
                },
                {
                    data: 'bikePlateNumber',
                    render: function (data) {
                        return `<span class="text-muted">${data || 'N/A'}</span>`;
                    }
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
                                className: 'js-rider-view',
                                attrs: { 'data-id': row.userId, 'data-riderId': row.id }
                            },
                            {
                                label: isActive ? 'Deactivate' : 'Activate',
                                icon: isActive ? 'user-x' : 'user-check',
                                className: 'js-rider-toggle-active',
                                danger: isActive,
                                attrs: { 'data-riderId': row.id, 'data-active': isActive ? '1' : '0' }
                            }
                        ]);
                    }
                }
            ],
            processing: true,
            serverSide: false,
            pageLength: 10,
            lengthMenu: [[10, 25, 50, 100], [10, 25, 50, 100]],
            language: {
                processing: '<div class="spinner-border text-primary" role="status"><span class="sr-only">Loading...</span></div>',
                emptyTable: "No riders found",
                zeroRecords: "No matching riders found",
                info: "Page <strong>_PAGE_</strong> of <strong>_PAGES_</strong>",
                infoEmpty: "No riders available",
                infoFiltered: "(filtered from _MAX_ total riders)",
                paginate: {
                    previous: '<i class="fa fa-chevron-left"></i>',
                    next: '<i class="fa fa-chevron-right"></i>'
                }
            },
            drawCallback: function () {
                if (typeof lucide !== 'undefined') {
                    lucide.createIcons();
                }
            }
        });
    }

    function handleAjaxError(xhr, defaultMsg) {
        const statusCode = xhr.status;
        let errorMsg = defaultMsg;

        try {
            if (xhr.responseJSON) {
                errorMsg = xhr.responseJSON.responseMsg || xhr.responseJSON.error || errorMsg;
            }
        } catch (e) { }

        if (statusCode === 500) {
            $.showCustomPopup({
                title: "Server Error (500)",
                iconClass: "fas fa-exclamation-triangle",
                message: `<p>Something went wrong on the server.</p>
                          <p>Please try again later or contact support at 
                             <a href="mailto:support@carrito.com" class="support-link">support@carrito.com</a>
                          </p>`
            });
        } else {
            showNotification(errorMsg, "error", statusCode);
        }
    }

    function getRiderDetails(riderId, forceRefresh = false) {
        if (!forceRefresh && riderDetailsCache[riderId]) {
            return Promise.resolve(riderDetailsCache[riderId]);
        }

        return new Promise((resolve, reject) => {
            let settled = false;
            ajaxRequest({
                url: `${baseApiUrl}/api/Rider/${riderId}`,
                method: 'GET',
                showMessage: false,
                onSuccess: response => {
                    settled = true;
                    if (response.status === 200 && response.data) {
                        riderDetailsCache[riderId] = response.data;
                        resolve(response.data);
                    } else {
                        reject();
                    }
                },
                onComplete: () => {
                    if (!settled) reject();
                }
            });
        });
    }

    function editRider(riderId) {
        getRiderDetails(riderId, true).then(riderData => {
            const r = riderData;
            const photoUrl = (path) => path ? baseApiUrl + "/" + path : null;

            selectedFiles.editRider = {};

            const editFormHtml = `
                <form id="frmEditRider">
                    <div class="form-group"><label>Full Name</label><input type="text" id="editRiderFullName" value="${r.fullName || ''}" required placeholder="Enter Full Name"></div>
                    <div class="form-group"><label>Email</label><input type="email" id="editRiderEmail" value="${r.email || ''}" placeholder="Enter Email"></div>
                    <div class="form-group"><label>Phone</label><input type="tel" id="editRiderPhone" value="${r.phone || ''}" disabled></div>
                    <div class="form-group"><label>Bike Plate Number</label><input type="text" id="editRiderBikePlate" value="${r.bikePlateNumber || ''}" placeholder="Enter Bike Plate Number"></div>
                    <div class="form-group"><label>Bike Model</label><input type="text" id="editRiderBikeModel" value="${r.bikeModel || ''}" placeholder="Enter Bike Model"></div>
                    <div class="form-group"><label>Driving License No</label><input type="text" id="editRiderDrivingLicense" value="${r.drivingLicenseNo || ''}" placeholder="Enter Driving License No"></div>
                    <div class="form-group">
                        <label>Status</label>
                        <select id="editRiderIsActive" class="form-control">
                            <option value="true" ${r.isActive !== 0 && r.isActive !== false ? 'selected' : ''}>Active</option>
                            <option value="false" ${r.isActive === 0 || r.isActive === false ? 'selected' : ''}>Inactive</option>
                        </select>
                    </div>

                    <hr style="margin: 20px 0;">
                    
                    <div class="form-group">
                        <label>Profile Photo</label>
                        <input type="file" id="editRiderProfilePhoto" accept="image/*">
                        <small class="text-muted">Leave empty to keep current</small>
                    </div>
                    <div class="form-group">
                        <label>NIC Front Photo</label>
                        <input type="file" id="editRiderNICFront" accept="image/*">
                    </div>
                    <div class="form-group">
                        <label>NIC Back Photo</label>
                        <input type="file" id="editRiderNICBack" accept="image/*">
                    </div>
                    <div class="form-group">
                        <label>Bike Photo</label>
                        <input type="file" id="editRiderBikePhoto" accept="image/*">
                    </div>
                </form>
            `;

            $.dynamicModal({
                title: "Edit Rider",
                bodyHtml: editFormHtml,
                buttons: [
                    { text: "Cancel", class: "btn-outline", action: "close" },
                    { text: "Update Rider", class: "btn-primary", action: "save" }
                ],
                onButtonClick: function (action) {
                    if (action === "save") {
                        updateRider(riderId);
                        return true;
                    }
                }
            });

            initUploader('#editRiderProfilePhoto', 'editRider', 'profile', photoUrl(r.profilePhotoFilePath));
            initUploader('#editRiderNICFront', 'editRider', 'nicFront', photoUrl(r.nicFrontPhotoFilePath));
            initUploader('#editRiderNICBack', 'editRider', 'nicBack', photoUrl(r.nicBackPhotoFilePath));
            initUploader('#editRiderBikePhoto', 'editRider', 'bike', photoUrl(r.bikePhotoFilePath));
        });
    }

    function updateRider(riderId) {
        const formData = new FormData();
        const files = selectedFiles.editRider;

        formData.append('FullName', $('#editRiderFullName').val().trim());
        formData.append('Email', $('#editRiderEmail').val().trim() || '');
        formData.append('IsActive', $('#editRiderIsActive').val());
        formData.append('BikePlateNumber', $('#editRiderBikePlate').val().trim());
        formData.append('BikeModel', $('#editRiderBikeModel').val().trim());
        formData.append('DrivingLicenseNo', $('#editRiderDrivingLicense').val().trim());

        if (files.profile) formData.append('ProfilePhoto', files.profile);
        if (files.nicFront) formData.append('NICFrontPhoto', files.nicFront);
        if (files.nicBack) formData.append('NICBackPhoto', files.nicBack);
        if (files.bike) formData.append('BikePhoto', files.bike);

        if (!$('#editRiderFullName').val()) {
            showNotification("Full Name is required", "error");
            return;
        }

        showNotification("Updating rider...", "info");

        ajaxRequest({
            url: `${baseApiUrl}/api/Rider/${riderId}/update`,
            method: 'PUT',
            data: formData,
            showMessage: true,
            onSuccess: (response) => {
                if (response.status === 200) {
                    $.dynamicModal.close();
                    delete riderDetailsCache[riderId];
                    ridersTable.ajax.reload(null, false);
                }
            }
        });
    }

    function toggleRiderActive(riderId, nextIsActive) {
        const formData = new FormData();
        formData.append('IsActive', String(nextIsActive));

        ajaxRequest({
            url: `${baseApiUrl}/api/Rider/${riderId}/update`,
            method: 'PUT',
            data: formData,
            processData: false,
            contentType: false,
            showMessage: true,
            onSuccess: (response) => {
                if (response && response.status === 200) {
                    delete riderDetailsCache[riderId];
                    ridersTable.ajax.reload(null, false);
                }
            }
        });
    }

    // Button Clicks Functions
    $(document).on('click', '.action-btn.view[data-type="rider"], .js-rider-view', function () {
        const riderId = $(this).data('riderid');

        getRiderDetails(riderId).then(riderData => {
            const r = riderData;
            const photoUrl = path => path ? (path.startsWith('http') ? path : `${baseApiUrl}/${path}`) : null;
            const active = (r.status === 1 || r.status === '1' || r.status === true);
            const initials = (r.fullName || 'R').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            const esc = str => str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') : '';
            const dateFormatted = r.createdAt ? new Date(r.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-';
            const updatedFormatted = r.updatedAt ? new Date(r.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Never';
            const avatarSrc = photoUrl(r.profilePhotoFilePath);

            const avatarHtml = avatarSrc
                ? `<img src="${avatarSrc}" alt="${esc(r.fullName)}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover; border: 2px solid #e2e8f0; flex-shrink: 0;">`
                : `<div style="width: 50px; height: 50px; border-radius: 50%; background: #16a34a; color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex-shrink: 0;">${initials}</div>`;

            function renderDocThumb(path, label) {
                const fullUrl = photoUrl(path);
                if (!fullUrl) return `<div style="color:#94a3b8; font-size:12px;">No ${label}</div>`;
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
                            <h3 style="margin: 0 0 4px; color: #0f172a; font-size: 18px; word-break: break-all;">${esc(r.fullName) || 'N/A'}</h3>
                            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                                <span class="badge" style="background: rgba(16, 185, 129, 0.1); color: #059669; font-weight: 600; padding: 3px 8px; border-radius: 4px; font-size: 12px;">Rider #${r.id || riderId}</span>
                                <span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>
                            </div>
                        </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 13px; margin-bottom: 18px;">
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Phone Number</span>
                            <strong style="color: #0f172a;">${esc(r.phone) || '-'}</strong>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Email Address</span>
                            <strong style="color: #0f172a; word-break: break-all;">${esc(r.email) || 'Not provided'}</strong>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">CNIC / NIC No</span>
                            <strong style="color: #0f172a;">${esc(r.nic) || '-'}</strong>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Driving License</span>
                            <strong style="color: #0f172a;">${esc(r.drivingLicenseNo) || '-'}</strong>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Bike Plate & Model</span>
                            <strong style="color: #059669;">${esc(r.bikePlateNumber) || '-'}</strong>${r.bikeModel ? ` <span style="color:#64748b;">(${esc(r.bikeModel)})</span>` : ''}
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

                    <div style="margin-bottom: 14px;">
                        <h4 style="font-size: 13px; color: #475569; margin: 0 0 8px;">Bike Photos</h4>
                        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;">
                            ${renderDocThumb(r.bikeFrontPhotoFilePath, 'Bike Front')}
                            ${renderDocThumb(r.bikeBackPhotoFilePath, 'Bike Back')}
                            ${renderDocThumb(r.bikeLeftPhotoFilePath, 'Bike Left')}
                            ${renderDocThumb(r.bikeRightPhotoFilePath, 'Bike Right')}
                        </div>
                    </div>

                    <div>
                        <h4 style="font-size: 13px; color: #475569; margin: 0 0 8px;">Documents &amp; Identity</h4>
                        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;">
                            ${renderDocThumb(r.nicFrontPhotoFilePath, 'NIC Front')}
                            ${renderDocThumb(r.nicBackPhotoFilePath, 'NIC Back')}
                            ${renderDocThumb(r.licenseFrontPhotoFilePath, 'License Front')}
                            ${renderDocThumb(r.licenseBackPhotoFilePath, 'License Back')}
                        </div>
                    </div>
                </div>
            `;

            $.dynamicModal({
                title: `Rider Details - #${r.id || riderId}`,
                bodyHtml: detailsHtml,
                buttons: [{ text: "Close", class: "btn-outline", action: "close" }]
            });

            if (window.lucide) lucide.createIcons();
        });
    });

    $(document).on('click', '.action-btn.edit[data-type="rider"], .js-rider-edit', function () {
        const riderId = $(this).data('riderid');
        editRider(riderId);
    });

    $(document).on('click', '.js-rider-toggle-active', function () {
        const riderId = $(this).data('riderid');
        const nextIsActive = String($(this).data('active')) !== '1';
        confirmStatusToggle('rider', nextIsActive, () => toggleRiderActive(riderId, nextIsActive));
    });

    initializeDataTable();
});