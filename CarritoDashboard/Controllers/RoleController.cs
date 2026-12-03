using Microsoft.AspNetCore.Mvc;

namespace CarritoDashboard.Controllers
{
    public class RoleController : Controller
    {
        public IActionResult Index(int roleType = 1)
        {
            if (roleType == 2)
            {
                return RedirectToAction(nameof(AdminRoles));
            }
            return RedirectToAction(nameof(SystemRoles));
        }

        public IActionResult SystemRoles()
        {
            ViewBag.RoleType = 1;
            ViewBag.PageTitle = "System Roles";
            ViewBag.PageSubtitle = "Built-in system roles (read-only)";
            return View("Index");
        }

        public IActionResult AdminRoles()
        {
            ViewBag.RoleType = 2;
            ViewBag.PageTitle = "Admin Roles";
            ViewBag.PageSubtitle = "Create admin roles and manage module permissions";
            return View("Index");
        }
    }
}
