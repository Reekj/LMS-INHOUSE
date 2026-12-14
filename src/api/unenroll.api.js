import api from "./axios";

// Student: ask to leave a course, with a reason.
export const requestUnenroll = (courseId, reason) => {
  return api.post("/unenroll-requests", { courseId, reason });
};

// Student: their own requests, newest first.
export const getMyUnenrollRequests = () => {
  return api.get("/unenroll-requests/mine");
};

// School admin: the institution's requests, optionally by status.
export const getUnenrollRequests = (status) => {
  return api.get("/unenroll-requests", { params: status ? { status } : {} });
};

// School admin: decision is "approve" or "reject".
export const decideUnenrollRequest = (id, decision, note = "") => {
  return api.patch(`/unenroll-requests/${id}`, { decision, note });
};
