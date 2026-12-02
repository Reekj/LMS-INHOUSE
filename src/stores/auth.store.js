import { defineStore } from "pinia";
import { loginUser, logoutUser } from "../api/auth.api";
import { setToken, clearToken } from "../utils/token";
import { clearStudentCaches } from "../utils/studentCache";

const STORAGE_KEY = "uniosun_lms_auth";

function safeParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function sanitizeText(value) {
  return String(value || "").replace(/[<>]/g, "").trim();
}

function getStoredAuth() {
  const stored = safeParse(localStorage.getItem(STORAGE_KEY));

  if (!stored || !stored.user || !stored.token) {
    return {
      user: null,
      token: "",
      isAuthenticated: false,
    };
  }

  return {
    user: stored.user,
    token: stored.token,
    isAuthenticated: true,
  };
}

export const useAuthStore = defineStore("auth", {
  state: () => ({
    ...getStoredAuth(),
  }),

  getters: {
    userRole: (state) => state.user?.role || "",
    userName: (state) => state.user?.name || "Guest User",
    userInitials: (state) => {
      const name = state.user?.name || "Guest User";

      return name
        .split(" ")
        .filter(Boolean)
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    },
  },

  actions: {
    async login(payload) {
      const email = sanitizeText(payload.email).toLowerCase();
      const password = sanitizeText(payload.password);

      // If VITE_API_URL is configured, try calling the real backend API first
      if (import.meta.env.VITE_API_URL) {
        try {
          const res = await loginUser({
            loginKey: email,
            password,
            institutionCode: sanitizeText(payload.institutionCode).toLowerCase(),
          });

          const { token, user } = res.data;

          this.user = user;
          this.token = token;
          this.isAuthenticated = true;

          // Save token to token utility and state
          setToken(token);
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ user, token }));
          return user.role; // Return the role so the component can redirect
        } catch (err) {
          // With a backend configured, never fall back to the demo accounts:
          // a failed login must look like a failed login.
          if (err.response) {
            const { status, data } = err.response;
            if ([400, 403, 404].includes(status)) {
              throw new Error(data?.error || "Invalid credentials.", { cause: err });
            }
            throw new Error(data?.error || "The server could not complete your sign-in. Please try again.", { cause: err });
          }
          throw new Error("Cannot reach the server. Check your connection and try again.", { cause: err });
        }
      }

      // Offline demo mode: only when no backend is configured (VITE_API_URL unset).
      let role = "student";
      if (email.includes("admin") || email.includes("sola")) {
        role = "admin";
      } else if (email.includes("lecturer") || email.includes("folake")) {
        role = "lecturer";
      }

      const roleProfiles = {
        admin: {
          id: "adm-001",
          name: "Sola Adeyemi",
          email: "sola@uniosun.edu.ng",
          role: "admin",
          label: "Admin",
          identifier: "ADMIN/001",
          department: "Administration",
          phone: "+234 802 345 6789",
        },
        lecturer: {
          id: "lec-001",
          name: "Dr. Folake Adesanya",
          email: "folake@uniosun.edu.ng",
          role: "lecturer",
          label: "Lecturer",
          identifier: "STAFF/CSC/0042",
          department: "Computer Science",
          phone: "+234 803 456 7890",
        },
        student: {
          id: "stu-001",
          name: "Adebayo Johnson",
          email: "adebayo@student.uniosun.edu.ng",
          role: "student",
          label: "Student",
          identifier: "NRS/2021/042",
          department: "Nursing",
          level: "300L",
          phone: "+234 803 123 4567",
        },
      };

      if (!roleProfiles[role]) {
        throw new Error("Invalid login role selected.");
      }

      const selectedUser = { ...roleProfiles[role] };
      if (email && email.includes("@")) {
        selectedUser.email = email;
        const namePart = email.split("@")[0].replace(/[._-]/g, " ");
        const capitalized = namePart
          .split(" ")
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
        if (
          capitalized &&
          !email.includes("student") &&
          !email.includes("adebayo") &&
          !email.includes("sola") &&
          !email.includes("folake")
        ) {
          selectedUser.name = capitalized;
        }
      }

      const dummyToken = `dummy_${role}_token_${Date.now()}`;
      const authPayload = {
        user: selectedUser,
        token: dummyToken,
      };

      this.user = authPayload.user;
      this.token = authPayload.token;
      this.isAuthenticated = true;

      setToken(dummyToken);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(authPayload));
      return role;
    },

    async logout() {
      const token = this.token;

      // Clear state immediately to avoid routing guard race conditions
      this.user = null;
      this.token = "";
      this.isAuthenticated = false;
      clearToken();
      localStorage.removeItem(STORAGE_KEY);
      clearStudentCaches();

      // Empty the in-memory student stores too (imported lazily: they import this store).
      const [{ useStudentStore }, { useStudentTestsStore }, { useNotificationsStore }] = await Promise.all([
        import("./student.store"),
        import("./studentTests.store"),
        import("./notifications.store"),
      ]);
      useStudentStore().$reset();
      useStudentTestsStore().$reset();
      useNotificationsStore().$reset();

      if (import.meta.env.VITE_API_URL && token && !token.startsWith("dummy_")) {
        try {
          await logoutUser(token);
        } catch (err) {
          console.warn("Server logout request failed:", err);
        }
      }
    },
  },
});