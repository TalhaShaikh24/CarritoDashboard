/**
 * System Roles Module (Read-Only)
 */
let systemRolesData = [];

$(document).ready(() => {
    loadSystemRoles();
});

function loadSystemRoles() {
    ajaxRequest({
        url: `${baseApiUrl}/api/Role?roleType=1`,
        method: 'GET',
        showMessage: false,
        onSuccess: (response) => {
            if (response && response.status === 200 && Array.isArray(response.data)) {
                systemRolesData = response.data;
            } else {
                systemRolesData = [];
            }
            renderSystemRoleCards();
        },
        onError: () => {
            systemRolesData = [];
            renderSystemRoleCards();
        }
    });
}

function renderSystemRoleCards() {
    if (!systemRolesData || systemRolesData.length === 0) {
        $("#rolesGrid").html('<div class="text-muted" style="grid-column: 1 / -1; text-align: center; padding: 32px; background: #ffffff; border: 1px solid #C7D9C8; border-radius: 14px;">No system roles found.</div>');
        return;
    }

    const html = systemRolesData.map(role => `
        <div class="role-card">
            <div class="role-card-header">
                <div>
                    <h3 class="role-name">${role.name}</h3>
                    <p class="role-description text-muted">${role.description || 'Built-in system role (read-only).'}</p>
                </div>
                <span class="status-badge new">System Role</span>
            </div>
        </div>
    `).join('');

    $("#rolesGrid").html(html);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}
