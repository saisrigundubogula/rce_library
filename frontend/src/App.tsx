import { Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { Layout } from "@/components/layout/Layout";
import { AssistantWidget } from "@/components/assistant/AssistantWidget";
import { RequireAdmin, RequireLibrarian, RequireUser } from "@/components/guards";
import Home from "@/pages/Home";
import Discover from "@/pages/Discover";
import BookDetail from "@/pages/BookDetail";
import Categories from "@/pages/Categories";
import About from "@/pages/About";
import Feedback from "@/pages/Feedback";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import Dashboard from "@/pages/Dashboard";
import Admin from "@/pages/Admin";
import LoginSelection from "@/pages/LoginSelection";
import NotFound from "@/pages/NotFound";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LoginSelection />} />
        <Route element={<Layout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/discover" element={<Discover />} />
          <Route path="/books/:id" element={<BookDetail />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/about" element={<About />} />
          <Route path="/feedback" element={<Feedback />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route
            path="/dashboard"
            element={
              <RequireUser>
                <Dashboard />
              </RequireUser>
            }
          />
          <Route
            path="/librarian"
            element={
              <RequireLibrarian>
                <Admin />
              </RequireLibrarian>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <Admin />
              </RequireAdmin>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <AssistantWidget />
      <Toaster position="bottom-right" />
    </>
  );
}