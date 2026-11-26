let storeEmployeesTable;
let employeeCache = {};
let storekeepersCache = [];
let rolesCache = [];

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
            $('.page-subtitle').text(`Managing employees for ${storeName}`);
        }
    }

    $('#employeeSearch').on('input', function () {
        if (storeEmployeesTable) {
            storeEmployeesTable.search(this.value).draw();
        }
    });

    fetchRoles();

    fetchStorekeepers().then(() => {
        populateStorekeeperFilter();
        initializeDataTable();
    });

    $(document).on('storekeeperReady', function (e, skp) {
        if (skp && skp.storeName) {
            $('.page-subtitle').text(`Managing employees for ${skp.storeName}`);
        }
        populateStorekeeperFilter();
        if (storeEmployeesTable) {
            storeEmployeesTable.ajax.reload();
        }
    });

    $('#filterStorekeeper').on('change', function () {
        if (storeEmployeesTable) {
            storeEmployeesTable.ajax.reload();
        }
    });
});

function fetchRoles() {
    ajaxRequest({
        url: `${baseApiUrl}/api/Role`,
        method: 'GET',
        showMessage: false,
        onSuccess: (res) => {
            const items = res?.data || [];
            rolesCache = Array.isArray(items) ? items : (items.items || []);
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
    storeEmployeesTable = $('#storeEmployeesTable').DataTable({
        processing: true,
        serverSide: true,
        searching: true,
        ordering: false,
        autoWidth: false,
        pageLength: 10,
        ajax: function (data, callback) {
            const pageNumber = Math.floor(data.start / data.length) + 1;
            const pageSize = data.length;
            const searchValue = data.search?.value || $('#employeeSearch').val() || '';
            const storekeeperId = getActiveStorekeeperId();

            if (!storekeeperId) {
                callback({ draw: data.draw, recordsTotal: 0, recordsFiltered: 0, data: [] });
                return;
            }

            const params = {
                PageNumber: pageNumber,
                PageSize: pageSize,
                Search: searchValue
            };

            let cbCalled = false;
            ajaxRequest({
                url: `${baseApiUrl}/api/StoreEmployee/${storekeeperId}`,
                method: 'GET',
                data: params,
                isQuery: true,
                showMessage: false,
                onSuccess: function (response) {
                    cbCalled = true;
                    if (response && response.status === 200 && response.data) {
                        employeeCache = {};
                        const items = response.data.items || [];
                        items.forEach(emp => {
                            employeeCache[emp.id] = emp;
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
                    const initials = (data || 'E').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                    return `
                        <div style="display: flex; align-items: center; gap: 10px; max-width: 240px;">
                            <div style="width: 36px; height: 36px; border-radius: 50%; background: #e0f2fe; color: #0284c7; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; flex-shrink: 0;">
                                ${initials}
                            </div>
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
                data: 'jobTitle',
                render: function (data) {
                    return `<span class="badge" style="background: rgba(2, 132, 199, 0.08); color: #0284c7; font-weight: 600; padding: 4px 10px; border-radius: 6px; font-size: 12.5px; display: inline-block;">${escapeHtml(data || 'Staff')}</span>`;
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
                data: 'isActive',
                render: function (data) {
                    const active = (data === 1 || data === true || data === '1');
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
                            <button type="button" class="action-btn view btn-view-emp" data-id="${row.id}" title="View Details">
                                <i style="width: 18px;" data-lucide="eye"></i>
                            </button>
                            <button type="button" class="action-btn edit btn-edit-emp" data-id="${row.id}" title="Edit Employee">
                                <i style="width: 18px;" data-lucide="square-pen"></i>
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
// ADD EMPLOYEE
// -----------------------------------------------------------------------------
$('#btnAddNewEmployee').on('click', function () {
    const storekeeperId = getActiveStorekeeperId();
    if (!storekeeperId) {
        showNotification("Please select or assign a storekeeper first.", "warning");
        return;
    }

    const rolesOptions = rolesCache.map(r => `<option value="${r.id}">${escapeHtml(r.name || r.roleName)}</option>`).join('');

    const formHtml = `
        <form id="frmAddEmployee">
            <div class="form-row">
                <div class="form-group">
                    <label>Full Name</label>
                    <input type="text" id="empFullName" class="form-control" placeholder="e.g. Ali Ahmed" required>
                </div>
                <div class="form-group">
                    <label>Job Title</label>
                    <input type="text" id="empJobTitle" class="form-control" placeholder="e.g. Cashier, Store Manager" required>
                </div>
            </div>

            <div class="form-row" style="margin-top: 12px;">
                <div class="form-group">
                    <label>Username</label>
                    <input type="text" id="empUsername" class="form-control" placeholder="e.g. aliahmad01" required>
                </div>
                <div class="form-group">
                    <label>Password</label>
                    <input type="password" id="empPassword" class="form-control" placeholder="Strong password" required>
                </div>
            </div>

            <div class="form-row" style="margin-top: 12px;">
                <div class="form-group">
                    <label>Phone Number</label>
                    <input type="text" id="empPhone" class="form-control" placeholder="03001234567" maxlength="11" required>
                    <small style="color: #64748b; font-size: 11px;">Format: 03001234567 (11 digits starting with 03)</small>
                </div>
                <div class="form-group">
                    <label>Email Address</label>
                    <input type="email" id="empEmail" class="form-control" placeholder="ali@example.com">
                </div>
            </div>

            <div class="form-row" style="margin-top: 12px;">
                <div class="form-group">
                    <label>Assign Role (Optional)</label>
                    <select id="empRoleId" class="form-control">
                        <option value="">No specific role</option>
                        ${rolesOptions}
                    </select>
                </div>
                <div class="form-group">
                    <label>Status</label>
                    <select id="empIsActive" class="form-control">
                        <option value="true" selected>Active</option>
                        <option value="false">Inactive</option>
                    </select>
                </div>
            </div>
        </form>
    `;

    $.dynamicModal({
        title: "Add Store Employee",
        bodyHtml: formHtml,
        buttons: [
            { text: "Cancel", class: "btn-outline", action: "close" },
            { text: "Create Employee", class: "btn-primary", action: "save" }
        ],
        onButtonClick: function (action) {
            if (action === "save") {
                submitNewEmployee();
                return false;
            }
        }
    });
});

function submitNewEmployee() {
    const fullName = $('#empFullName').val().trim();
    const jobTitle = $('#empJobTitle').val().trim();
    const username = $('#empUsername').val().trim();
    const password = $('#empPassword').val();
    const phone = $('#empPhone').val().trim();
    const email = $('#empEmail').val().trim();
    const roleIdVal = $('#empRoleId').val();
    const isActive = $('#empIsActive').val() === 'true';

    if (!fullName) {
        showNotification("Full name is required.", "error");
        $('#empFullName').focus();
        return;
    }
    if (!jobTitle) {
        showNotification("Job title is required.", "error");
        $('#empJobTitle').focus();
        return;
    }
    if (!username) {
        showNotification("Username is required.", "error");
        $('#empUsername').focus();
        return;
    }
    if (!password) {
        showNotification("Password is required.", "error");
        $('#empPassword').focus();
        return;
    }
    if (!phone) {
        showNotification("Phone number is required.", "error");
        $('#empPhone').focus();
        return;
    }

    const phoneRegex = /^03\d{2}?\d{7}$/;
    if (!phoneRegex.test(phone)) {
        showNotification("Invalid phone number format. Example: 03001234567", "error");
        $('#empPhone').focus();
        return;
    }

    const storekeeperId = getActiveStorekeeperId();
    if (!storekeeperId) {
        showNotification("Storekeeper is not identified.", "error");
        return;
    }

    const payload = {
        storekeeperId: parseInt(storekeeperId, 10),
        jobTitle: jobTitle,
        username: username,
        password: password,
        fullName: fullName,
        phone: phone,
        email: email || null,
        isActive: isActive,
        roleId: roleIdVal ? parseInt(roleIdVal, 10) : null
    };

    showNotification("Creating employee...", "info");

    ajaxRequest({
        url: `${baseApiUrl}/api/StoreEmployee`,
        method: 'POST',
        data: payload,
        contentType: 'application/json',
        showMessage: true,
        onSuccess: (res) => {
            if (res && (res.status === 200 || res.status === 201)) {
                $.dynamicModal.close();
                if (storeEmployeesTable) {
                    storeEmployeesTable.ajax.reload(null, false);
                }
            } else {
                showNotification(res?.responseMsg || "Failed to create employee.", "error");
            }
        }
    });
}

// -----------------------------------------------------------------------------
// VIEW EMPLOYEE DETAILS
// -----------------------------------------------------------------------------
$(document).on('click', '.btn-view-emp', function () {
    const id = $(this).data('id');
    const emp = employeeCache[id];

    let rendered = false;
    ajaxRequest({
        url: `${baseApiUrl}/api/StoreEmployee/GetById/${id}`,
        method: 'GET',
        showMessage: false,
        onSuccess: (res) => {
            rendered = true;
            const data = (res && res.status === 200 && res.data) ? res.data : emp;
            renderEmployeeDetailsModal(data);
        },
        onComplete: () => {
            if (!rendered) renderEmployeeDetailsModal(emp);
        }
    });
});

function renderEmployeeDetailsModal(emp) {
    if (!emp) return;

    const active = (emp.isActive === 1 || emp.isActive === true || emp.isActive === '1');
    const dateFormatted = emp.createdAt ? new Date(emp.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-';
    const updatedFormatted = emp.updatedAt ? new Date(emp.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Never';
    const initials = (emp.fullName || 'E').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

    const detailsHtml = `
        <div style="padding: 10px 0;">
            <div style="display: flex; align-items: center; gap: 14px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; margin-bottom: 20px;">
                <div style="width: 50px; height: 50px; border-radius: 50%; background: #0284c7; color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex-shrink: 0;">
                    ${initials}
                </div>
                <div style="flex: 1; min-width: 0;">
                    <h3 style="margin: 0 0 4px; color: #0f172a; font-size: 18px; word-break: break-all;">${escapeHtml(emp.fullName || 'N/A')}</h3>
                    <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                        <span class="badge" style="background: rgba(2, 132, 199, 0.1); color: #0284c7; font-weight: 600; padding: 3px 8px; border-radius: 4px; font-size: 12px;">${escapeHtml(emp.jobTitle || 'Staff')}</span>
                        <span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>
                    </div>
                </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 13px;">
                <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Username</span>
                    <strong style="color: #0f172a;">@${escapeHtml(emp.username || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Phone Number</span>
                    <strong style="color: #0f172a;">${escapeHtml(emp.phone || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Email Address</span>
                    <strong style="color: #0f172a; word-break: break-all;">${escapeHtml(emp.email || '-')}</strong>
                </div>
                <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                    <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Store ID</span>
                    <strong style="color: #0284c7;">#STORE-${emp.storekeeperId || '-'}</strong>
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
        </div>
    `;

    $.dynamicModal({
        title: `Employee Details - #${emp.id}`,
        bodyHtml: detailsHtml,
        buttons: [
            { text: "Close", class: "btn-outline", action: "close" }
        ]
    });
}

// -----------------------------------------------------------------------------
// EDIT EMPLOYEE
// -----------------------------------------------------------------------------
$(document).on('click', '.btn-edit-emp', function () {
    const id = $(this).data('id');
    const emp = employeeCache[id];
    if (!emp) return;

    const active = (emp.isActive === 1 || emp.isActive === true || emp.isActive === '1');

    const editHtml = `
        <form id="frmEditEmployee">
            <div class="form-group" style="margin-bottom: 12px;">
                <label>Full Name</label>
                <input type="text" id="editEmpFullName" class="form-control" value="${escapeHtml(emp.fullName || '')}" required>
            </div>

            <div class="form-group" style="margin-bottom: 12px;">
                <label>Job Title</label>
                <input type="text" id="editEmpJobTitle" class="form-control" value="${escapeHtml(emp.jobTitle || '')}" required>
            </div>

            <div class="form-group" style="margin-bottom: 12px;">
                <label>Phone Number</label>
                <input type="text" id="editEmpPhone" class="form-control" value="${escapeHtml(emp.phone || '')}" maxlength="11" required>
            </div>

            <div class="form-group" style="margin-bottom: 12px;">
                <label>Email Address</label>
                <input type="email" id="editEmpEmail" class="form-control" value="${escapeHtml(emp.email || '')}">
            </div>

            <div class="form-group" style="margin-bottom: 12px;">
                <label>Status</label>
                <select id="editEmpIsActive" class="form-control">
                    <option value="true" ${active ? 'selected' : ''}>Active</option>
                    <option value="false" ${!active ? 'selected' : ''}>Inactive</option>
                </select>
            </div>
        </form>
    `;

    $.dynamicModal({
        title: `Edit Employee - ${escapeHtml(emp.fullName || '')}`,
        bodyHtml: editHtml,
        buttons: [
            { text: "Cancel", class: "btn-outline", action: "close" },
            { text: "Update Employee", class: "btn-primary", action: "save" }
        ],
        onButtonClick: function (action) {
            if (action === "save") {
                submitEditEmployee(id);
                return false;
            }
        }
    });
});

function submitEditEmployee(employeeId) {
    const fullName = $('#editEmpFullName').val().trim();
    const jobTitle = $('#editEmpJobTitle').val().trim();
    const phone = $('#editEmpPhone').val().trim();
    const email = $('#editEmpEmail').val().trim();
    const isActive = $('#editEmpIsActive').val() === 'true';

    if (!fullName) {
        showNotification("Full name is required.", "error");
        $('#editEmpFullName').focus();
        return;
    }
    if (!jobTitle) {
        showNotification("Job title is required.", "error");
        $('#editEmpJobTitle').focus();
        return;
    }
    if (!phone) {
        showNotification("Phone number is required.", "error");
        $('#editEmpPhone').focus();
        return;
    }

    const phoneRegex = /^03\d{2}?\d{7}$/;
    if (!phoneRegex.test(phone)) {
        showNotification("Invalid phone number format. Example: 03001234567", "error");
        $('#editEmpPhone').focus();
        return;
    }

    const payload = {
        fullName: fullName,
        jobTitle: jobTitle,
        phone: phone,
        email: email || null,
        isActive: isActive
    };

    showNotification("Updating employee...", "info");

    ajaxRequest({
        url: `${baseApiUrl}/api/StoreEmployee/${employeeId}`,
        method: 'PUT',
        data: payload,
        contentType: 'application/json',
        showMessage: true,
        onSuccess: (res) => {
            if (res && res.status === 200) {
                $.dynamicModal.close();
                if (storeEmployeesTable) {
                    storeEmployeesTable.ajax.reload(null, false);
                }
            } else {
                showNotification(res?.responseMsg || "Failed to update employee.", "error");
            }
        }
    });
}
