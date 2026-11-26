using Microsoft.AspNetCore.Mvc;

namespace CarritoDashboard.Controllers
{
    public class StoreEmployeeController : Controller
    {
        public IActionResult Index()
        {
            ViewBag.PageTitle = "Store Employees";
            ViewBag.PageSubtitle = "Manage store employees and staff";
            return View();
        }
    }
}
