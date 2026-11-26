using Microsoft.AspNetCore.Mvc;

namespace CarritoDashboard.Controllers
{
    public class StoreRiderController : Controller
    {
        public IActionResult Index()
        {
            ViewBag.PageTitle = "Store Priority Riders";
            ViewBag.PageSubtitle = "Manage priority riders to the store";
            return View();
        }
    }
}
