let customersTable;
let customerDetailsCache = {};

// Store files from uploader plugin
let selectedFiles = {
    newCustomer: {},
    editCustomer: {}
};

$(document).ready(() => {

    // Search
    $('#customerSearch').on('input', function () {
        customersTable.search(this.value).draw();
    });

    function initializeDataTable() {
        customersTable = $('#customersTable').DataTable({

            ajax: {
                url: `${baseApiUrl}/api/Customer`,
                type: 'GET',
                dataSrc: response => {
                    if (response.status === 200 && response.data?.items) {
                        return response.data.items;
                    }
                    showNotification(response.responseMsg || "Failed to load customers", "error");
                    return [];
                },
                error: (xhr) => handleAjaxError(xhr, "Failed to load customers")
            },
            columns: [
                {
                    data: 'fullName',
                    render: (d, type, row) => {
                        const name = d || 'N/A';
                        const initials = name.trim().split(/\s+/).filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'C';
                        const rawPhoto = (row.profilePhotoFilePath || '').trim();
                        const photo = (rawPhoto && rawPhoto.toLowerCase() !== 'null')
                            ? (rawPhoto.startsWith('http') ? rawPhoto : `${baseApiUrl}/${rawPhoto.replace(/^\/+/, '')}`)
                            : null;
                        const fallbackHtml = `<div style="width: 36px; height: 36px; border-radius: 50%; background: #173E32; color: #DDF49B; display: ${photo ? 'none' : 'flex'}; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; flex-shrink: 0;">${initials}</div>`;
                        const avatarHtml = photo
                            ? `<img src="${photo}" alt="${name}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 1px solid #C7D9C8; flex-shrink: 0;" onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.style.display='flex';">${fallbackHtml}`
                            : fallbackHtml;
                        return `
                            <div style="display: flex; align-items: center; gap: 10px;">
                                ${avatarHtml}
                                <strong>${name}</strong>
                            </div>
                        `;
                    }
                },
                { data: 'email', render: d => `<span class="text-muted">${d || 'Not provided'}</span>` },
                { data: 'phone', render: d => `<span class="text-muted">${d || 'N/A'}</span>` },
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
                    render: (data, type, row) => {
                        const isActive = row.isActive === 1 || row.isActive === true;
                        return renderActionDropdown([
                            {
                                label: 'View Details',
                                icon: 'eye',
                                className: 'js-customer-view',
                                attrs: { 'data-id': row.userId, 'data-customerId': row.id }
                            },
                            {
                                label: isActive ? 'Deactivate' : 'Activate',
                                icon: isActive ? 'user-x' : 'user-check',
                                className: 'js-customer-toggle-active',
                                danger: isActive,
                                attrs: { 'data-customerId': row.id, 'data-active': isActive ? '1' : '0' }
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
                emptyTable: "No customers found",
                info: "Page <strong>_PAGE_</strong> of <strong>_PAGES_</strong>",
                paginate: {
                    previous: '<i class="fa fa-chevron-left"></i>',
                    next: '<i class="fa fa-chevron-right"></i>'
                }
            },
            drawCallback: () => lucide?.createIcons(),
        });
    }

    function handleAjaxError(xhr, defaultMsg) {
        const statusCode = xhr.status;
        let errorMsg = defaultMsg;
        try {
            if (xhr.responseJSON) errorMsg = xhr.responseJSON.responseMsg || errorMsg;
        } catch (e) { }

        if (statusCode === 500) {
            $.showCustomPopup({
                title: "Server Error (500)",
                iconClass: "fas fa-exclamation-triangle",
                message: `Something went wrong on the server.<br>Please contact <a href="mailto:support@carrito.com">support@carrito.com</a>`
            });
        } else {
            showNotification(errorMsg, "error");
        }
    }

    function getCustomerDetails(customerId, forceRefresh = false) {
        if (!forceRefresh && customerDetailsCache[customerId]) {
            return Promise.resolve(customerDetailsCache[customerId]);
        }

        return new Promise((resolve, reject) => {
            let settled = false;
            ajaxRequest({
                url: `${baseApiUrl}/api/Customer/${customerId}`,
                method: 'GET',
                showMessage: false,
                onSuccess: response => {
                    settled = true;
                    if (response.status === 200 && response.data) {
                        customerDetailsCache[customerId] = response.data;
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

    function editCustomer(customerId) {
        getCustomerDetails(customerId, true).then(customer => {
            const user = customer || {};
            selectedFiles.editCustomer = {};
            debugger
            const editFormHtml = `
                <form id="frmEditCustomer">
                    <div class="form-group"><label>Full Name</label><input type="text" id="editCustomerFullName" value="${user.fullName || ''}" required placeholder="Enter Full Name"></div>
                    <div class="form-group"><label>Email</label><input type="email" id="editCustomerEmail" value="${user.email || ''}" placeholder="Enter Email"></div>
                    <div class="form-group"><label>Phone</label><input type="tel" id="editCustomerPhone" value="${user.phone || ''}" disabled></div>
                    <div class="form-group">
                        <label>Status</label>
                        <select id="editCustomerIsActive" class="form-control">
                            <option value="true" ${user.isActive !== false && user.isActive !== 0 ? 'selected' : ''}>Active</option>
                            <option value="false" ${user.isActive === false || user.isActive === 0 ? 'selected' : ''}>Inactive</option>
                        </select>
                    </div>

                    <hr style="margin:20px 0;">

                    <div class="form-group">
                        <label>Profile Photo</label>
                        <input type="file" id="editCustomerProfilePhoto" accept="image/*">
                        <small>Leave empty to keep current</small>
                    </div>
                </form>
            `;

            $.dynamicModal({
                title: "Edit Customer",
                bodyHtml: editFormHtml,
                buttons: [
                    { text: "Cancel", class: "btn-outline", action: "close" },
                    { text: "Update Customer", class: "btn-primary", action: "save" }
                ],
                onButtonClick: action => {
                    if (action === "save") {
                        updateCustomer(customerId);
                        return true;
                    }
                }
            });

            initUploader('#editCustomerProfilePhoto', 'editCustomer', 'profile',
                customer.profilePhotoFilePath ? `${baseApiUrl}/${customer.profilePhotoFilePath}` : null);
        });
    }

    function updateCustomer(customerId) {
        const formData = new FormData();

        formData.append('FullName', $('#editCustomerFullName').val().trim());
        formData.append('Email', $('#editCustomerEmail').val().trim() || '');
        formData.append('IsActive', $('#editCustomerIsActive').val());

        const files = selectedFiles.editCustomer;
        if (files.profile) formData.append('ProfilePhoto', files.profile);

        if (!$('#editCustomerFullName').val()) {
            showNotification("Full Name is required", "error");
            return;
        }

        showNotification("Updating customer...", "info");

        ajaxRequest({
            url: `${baseApiUrl}/api/Customer/${customerId}`,
            method: 'PUT',
            data: formData,
            processData: false,
            contentType: false,
            showMessage: true,
            onSuccess: response => {
                if (response.status === 200) {
                    $.dynamicModal.close();
                    delete customerDetailsCache[customerId];
                    customersTable.ajax.reload(null, false);
                }
            }
        });
    }

    function toggleCustomerActive(customerId, nextIsActive) {
        const formData = new FormData();
        formData.append('IsActive', String(nextIsActive));

        ajaxRequest({
            url: `${baseApiUrl}/api/Customer/${customerId}`,
            method: 'PUT',
            data: formData,
            processData: false,
            contentType: false,
            showMessage: true,
            onSuccess: response => {
                if (response && response.status === 200) {
                    delete customerDetailsCache[customerId];
                    customersTable.ajax.reload(null, false);
                }
            }
        });
    }

    // Event handlers
    $(document).on('click', '.action-btn.view[data-type="customer"], .js-customer-view', function () {

        const customerId = $(this).data('customerid');

        getCustomerDetails(customerId).then(customer => {
            const user = customer.user || customer || {};
            const photoUrl = p => p ? (p.startsWith('http') ? p : `${baseApiUrl}/${p}`) : null;
            const active = user.isActive !== false && user.isActive !== 0;
            const initials = (user.fullName || 'C').trim().split(/\s+/).filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'C';
            const esc = str => str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') : '';
            const joinedFormatted = user.createdAt ? new Date(user.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-';
            const updatedFormatted = user.updatedAt ? new Date(user.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Never';
            const rawAvatar = (customer.profilePhotoFilePath || '').trim();
            const avatarSrc = (rawAvatar && rawAvatar.toLowerCase() !== 'null') ? photoUrl(rawAvatar) : null;

            const avatarFallback = `<div style="width: 50px; height: 50px; border-radius: 50%; background: #173E32; color: #DDF49B; display: ${avatarSrc ? 'none' : 'flex'}; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex-shrink: 0;">${esc(initials)}</div>`;
            const avatarHtml = avatarSrc
                ? `<img src="${avatarSrc}" alt="${esc(user.fullName)}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover; border: 2px solid #C7D9C8; flex-shrink: 0;" onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.style.display='flex';">${avatarFallback}`
                : avatarFallback;

            let addressesHtml = '<p style="color: #64748b; font-size: 13px; margin: 0;">No addresses added yet.</p>';
            if (customer.addresses?.length > 0) {
                addressesHtml = customer.addresses.map(a => `
                    <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid ${a.isDefault ? '#bae6fd' : '#f1f5f9'}; margin-bottom: 8px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                            <strong style="color: #0f172a; font-size: 13px;">${esc(a.city || '')}${a.state ? `, ${esc(a.state)}` : ''}</strong>
                            ${a.isDefault ? '<span class="badge" style="background: rgba(2, 132, 199, 0.1); color: #0284c7; font-weight: 600; padding: 2px 8px; border-radius: 4px; font-size: 11px;">Default</span>' : ''}
                        </div>
                        <p style="margin: 0 0 4px; color: #334155; font-size: 13px;">${esc(a.address || '')}</p>
                        <small style="color: #64748b; font-size: 11.5px;">Zip: ${esc(a.zipCode) || '—'}${a.latitude ? ` • Lat: ${a.latitude}, Lng: ${a.longitude}` : ''}</small>
                    </div>
                `).join('');
            }

            const detailsHtml = `
                <div style="padding: 10px 0;">
                    <div style="display: flex; align-items: center; gap: 14px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; margin-bottom: 20px;">
                        ${avatarHtml}
                        <div style="flex: 1; min-width: 0;">
                            <h3 style="margin: 0 0 4px; color: #0f172a; font-size: 18px; word-break: break-all;">${esc(user.fullName) || 'N/A'}</h3>
                            <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                                <span class="badge" style="background: rgba(2, 132, 199, 0.1); color: #0284c7; font-weight: 600; padding: 3px 8px; border-radius: 4px; font-size: 12px;">Customer</span>
                                <span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>
                            </div>
                        </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 13px; margin-bottom: 18px;">
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Phone Number</span>
                            <strong style="color: #0f172a;">${esc(user.phone) || '-'}</strong>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Email Address</span>
                            <strong style="color: #0f172a; word-break: break-all;">${esc(user.email) || 'Not provided'}</strong>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Customer ID</span>
                            <strong style="color: #0284c7;">#CUST-${customer.id || customerId}</strong>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Joined Date</span>
                            <span style="color: #334155;">${joinedFormatted}</span>
                        </div>
                        <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                            <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Last Updated</span>
                            <span style="color: #334155;">${updatedFormatted}</span>
                        </div>
                    </div>

                    <div>
                        <h4 style="font-size: 13px; color: #475569; margin: 0 0 8px;">Saved Addresses</h4>
                        ${addressesHtml}
                    </div>
                </div>
            `;

            $.dynamicModal({
                title: `Customer Details - #${customer.id || customerId}`,
                bodyHtml: detailsHtml,
                buttons: [{ text: "Close", class: "btn-outline", action: "close" }]
            });

            lucide?.createIcons();
        });
    });

    $(document).on('click', '.action-btn.edit[data-type="customer"], .js-customer-edit', function () {
        editCustomer($(this).data('customerid'));
    });

    $(document).on('click', '.js-customer-toggle-active', function () {
        const customerId = $(this).data('customerid');
        const nextIsActive = String($(this).data('active')) !== '1';
        confirmStatusToggle('customer', nextIsActive, () => toggleCustomerActive(customerId, nextIsActive));
    });

    initializeDataTable();
});