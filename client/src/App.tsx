import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Route, Switch, useLocation } from "wouter";
import { pageview } from "./lib/analytics";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import AdminGate from "./components/AdminGate";
import { localPages } from "@shared/localPages";

// Everything except the homepage is split out so coaching visitors
// don't download the shop, admin dashboards or chart libraries.
const Admin = lazy(() => import("./pages/Admin"));
const Calculator = lazy(() => import("./pages/Calculator"));
const AdminLeads = lazy(() => import("./pages/AdminLeads"));
const Success = lazy(() => import("./pages/Success"));
const Referral = lazy(() => import("./pages/Referral"));
const Shop = lazy(() => import("./pages/Shop"));
const Program = lazy(() => import("./pages/Program"));
const Game = lazy(() => import("./pages/Game"));
const Christmas = lazy(() => import("./pages/Christmas"));
const LocalPage = lazy(() => import("./pages/LocalPage"));
const LearnIndex = lazy(() => import("./pages/Learn").then(m => ({ default: m.LearnIndex })));
const LearnArticle = lazy(() => import("./pages/Learn"));

function Router() {
  // Client-side route changes count as page views (the first one is sent on load).
  const [location] = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    pageview(location);
  }, [location]);

  return (
    <Suspense fallback={<div className="min-h-screen" style={{ backgroundColor: "#54412F" }} />}>
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/calculator"} component={Calculator} />
      <Route path={"/admin"}>
        <AdminGate><Admin /></AdminGate>
      </Route>
      <Route path={"/admin/leads"}>
        <AdminGate><AdminLeads /></AdminGate>
      </Route>
      <Route path={"/shop"} component={Shop} />
      <Route path={"/program"} component={Program} />
      <Route path={"/game"} component={Game} />
      <Route path={"/christmas"} component={Christmas} />
      <Route path={"/success"} component={Success} />
      <Route path={"/ref/:code"} component={Referral} />
      <Route path={"/learn"} component={LearnIndex} />
      <Route path={"/learn/:slug"} component={LearnArticle} />
      {localPages.map(page => (
        <Route key={page.path} path={page.path}>
          <LocalPage page={page} />
        </Route>
      ))}

      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
