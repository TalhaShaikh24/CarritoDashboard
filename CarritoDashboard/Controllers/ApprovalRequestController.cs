using Microsoft.AspNetCore.Mvc;

namespace CarritoDashboard.Controllers
{
    public class ApprovalRequestController : Controller
    {
        public IActionResult Index()
        {
            ViewBag.PageTitle = "Approvals";
            ViewBag.PageSubtitle = "Review and approve storekeeper & rider requests";
            return View();
        }
    }
}
