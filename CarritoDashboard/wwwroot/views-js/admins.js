let adminsTable;
let adminDetailsCache = {};

$(document).ready(() => {
    $('#adminSearch').on('input', function () {
        adminsTable.search(this.value).draw();
    });

    initializeDataTable();
});

function initializeDataTable() {
    adminsTable = $('#adminsTable').DataTable({
        processing: true,
        serverSide: true,
        searching: true,
        ordering: false,
        pageLength: 10,
        ajax: function (data, callback) {
            const pageNumber = (data.start / data.length) + 1;

            $.ajax({
                url: baseApiUrl + '/api/Admin',
                type: 'GET',
                data: {
                    PageNumber: pageNumber,
                    PageSize: data.length,
                    Search: data.search.value
                },
                success: function (response) {
                    if (response.status === 200) {
                        callback({
                            draw: data.draw,
                            recordsTotal: response.data.totalRecords,
                            recordsFiltered: response.data.totalRecords,
                            data: response.data.items
                        });
                    }
                }
            });
        },
        columns: [
            { data: 'fullName', render: d => `<strong>${d || 'N/A'}</strong>` },
            { data: 'email', render: d => `<span class="text-muted">${d || 'N/A'}</span>` },
            { data: 'phone', render: d => `<span class="text-muted">${d || 'N/A'}</span>` },
            { data: 'designation', render: d => `<span class="badge badge-info">${d || 'N/A'}</span>` },
            {
                data: 'isActive',
                render: function (data) {
                    const isActive = data === 1;
                    return `<span class="status-badge ${isActive ? 'active' : 'inactive'}">${isActive ? 'Active' : 'Inactive'}</span>`;
                }
            },
            {
                data: null,
                className: 'text-center',
                render: function (data, type, row) {
                    return `
                    <div class="action-btns">
                        <button class="action-btn view" data-id="${row.id}">
                            <i style="width: 18px;" data-lucide="eye"></i>
                        </button>
                        ${PermissionManager.hasPermission("Admin", "Update")
                                        ? `
                                <button class="action-btn edit" data-id="${row.id}">
                                    <i style="width: 18px;" data-lucide="square-pen"></i>
                                </button>
                              `
                                        : ""
                                    }
                    </div>
                `;
                }

            }
        ],
        drawCallback: function () {
            lucide?.createIcons();
        }
    });
}

function addNewAdmin() {
    const payload = {
        FullName: $('#admFullName').val().trim(),
        Username: $('#admUsername').val().trim(),
        Password: $('#admPassword').val(),
        Email: $('#admEmail').val().trim(),
        Phone: $('#admPhone').val().trim(),
        Designation: $('#admDesignation').val().trim(),
        IsActive: $('#admIsActive').val() === "true",
        RoleId: 1 // Default Admin Role
    };

    if (!payload.FullName || !payload.Username || !payload.Password) {
        showNotification("Please fill required fields", "error");
        return;
    }

    ajaxRequest({
        url: baseApiUrl + '/api/Admin',
        method: 'POST',
        data: JSON.stringify(payload),
        contentType: 'application/json',
        onSuccess: (response) => {
            if (response.status === 200) {
                $.dynamicModal.close();
                adminsTable.ajax.reload();
            }
        }
    });
}

// Edit Admin Functionality
function editAdmin(adminId) {
    ajaxRequest({
        url: `${baseApiUrl}/api/Admin/${adminId}`,
        method: 'GET',
        onSuccess: (response) => {
            const adm = response.data;
            const editForm = `
                <form id="frmEditAdmin">
                    <div class="form-group"><label>Full Name</label><input type="text" id="editAdmFullName" value="${adm.fullName}" placeholder="Enter Full Name"></div>
                    <div class="form-group"><label>Designation</label><input type="text" id="editAdmDesignation" value="${adm.designation}" placeholder="Enter Designation"></div>
                    <div class="form-group"><label>Phone</label><input type="text" id="editAdmPhone" value="${adm.phone || ''}" disabled></div>
                    <div class="form-group">
                        <label>Status</label>
                        <select id="editAdmActive">
                            <option value="true" ${adm.isActive ? 'selected' : ''}>Active</option>
                            <option value="false" ${!adm.isActive ? 'selected' : ''}>Inactive</option>
                        </select>
                    </div>
                </form>`;

            $.dynamicModal({
                title: "Edit Admin",
                bodyHtml: editForm,
                buttons: [
                    { text: "Cancel", class: "btn-outline", action: "close" },
                    { text: "Update", class: "btn-primary", action: "save" }
                ],
                onButtonClick: function (action) {
                    if (action === "save") {
                        updateAdmin(adminId);
                        return true;
                    }
                }
            });
        }
    });
}

function updateAdmin(adminId) {
    const payload = {
        FullName: $('#editAdmFullName').val(),
        Designation: $('#editAdmDesignation').val(),
        IsActive: $('#editAdmActive').val() === "true",
        RoleId: 1
    };

    ajaxRequest({
        url: `${baseApiUrl}/api/Admin/${adminId}`,
        method: 'PUT',
        data: JSON.stringify(payload),
        contentType: 'application/json',
        onSuccess: () => {
            $.dynamicModal.close();
            adminsTable.ajax.reload(null, false);
        }
    });
}

// Event Listeners
$(document).on('click', '.action-btn.edit', function () {
    editAdmin($(this).data('id'));
});


// Get Admin Details and Show in Modal
$(document).on('click', '.action-btn.view', function () {
    const adminId = $(this).data('id');

    // API Call to /api/Admin/{id}
    ajaxRequest({
        url: `${baseApiUrl}/api/Admin/${adminId}`,
        method: 'GET',
        showMessage: false,
        onSuccess: (response) => {
            if (response.status === 200 && response.data) {
                const adm = response.data;
                const active = !!adm.isActive;
                const initials = (adm.fullName || 'A').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                const esc = str => str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') : '';
                const dateFormatted = adm.createdAt ? new Date(adm.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '-';
                const updatedFormatted = adm.updatedAt ? new Date(adm.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Never';

                const detailsHtml = `
                    <div style="padding: 10px 0;">
                        <div style="display: flex; align-items: center; gap: 14px; background: #f8fafc; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; margin-bottom: 20px;">
                            <div style="width: 50px; height: 50px; border-radius: 50%; background: #0284c7; color: white; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 18px; flex-shrink: 0;">
                                ${initials}
                            </div>
                            <div style="flex: 1; min-width: 0;">
                                <h3 style="margin: 0 0 4px; color: #0f172a; font-size: 18px; word-break: break-all;">${esc(adm.fullName) || 'N/A'}</h3>
                                <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
                                    <span class="badge" style="background: rgba(2, 132, 199, 0.1); color: #0284c7; font-weight: 600; padding: 3px 8px; border-radius: 4px; font-size: 12px;">${esc(adm.designation) || 'Admin'}</span>
                                    <span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>
                                </div>
                            </div>
                        </div>

                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 13px;">
                            <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                                <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Phone Number</span>
                                <strong style="color: #0f172a;">${esc(adm.phone) || '-'}</strong>
                            </div>
                            <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                                <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Email Address</span>
                                <strong style="color: #0f172a; word-break: break-all;">${esc(adm.email) || 'Not provided'}</strong>
                            </div>
                            <div style="background: #ffffff; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9;">
                                <span style="color: #64748b; display: block; font-size: 12px; margin-bottom: 2px;">Designation</span>
                                <strong style="color: #0284c7;">${esc(adm.designation) || '-'}</strong>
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
                    title: `Admin Details - #${adm.id || adminId}`,
                    bodyHtml: detailsHtml,
                    buttons: [{ text: "Close", class: "btn-outline", action: "close" }]
                });

                // Icons initialize karein
                lucide?.createIcons();
            }
        }
    });
});

$('#btnAddNewAdmin').click(function () {
    $.dynamicModal({
        title: "Add New Admin",
        bodyHtml: $('#adminFormTemplate').html(),
        buttons: [
            { text: "Cancel", class: "btn-outline", action: "close" },
            { text: "Create Admin", class: "btn-primary", action: "save" }
        ],
        onButtonClick: (action) => { if (action === "save") addNewAdmin(); }
    });
});