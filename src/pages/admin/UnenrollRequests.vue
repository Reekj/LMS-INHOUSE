<template>
  <div class="requests-page">
    <div class="page-header">
      <h1 class="page-title">Unenroll Requests</h1>
      <p class="page-subtitle">
        Students asking to leave a course. Approving removes the student from the course; their past
        submissions and grades are kept.
      </p>
    </div>

    <div class="status-tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="statusFilter === tab.value"
        :class="{ active: statusFilter === tab.value }"
        @click="changeStatus(tab.value)"
      >
        {{ tab.label }}
        <span v-if="tab.value === 'pending' && pendingCount" class="tab-count">{{ pendingCount }}</span>
      </button>
    </div>

    <p v-if="message" class="page-message" :class="{ error: messageIsError }">{{ message }}</p>

    <AppTable>
      <thead>
        <tr>
          <th>Student</th>
          <th>Course</th>
          <th>Reason</th>
          <th>Requested</th>
          <th>{{ statusFilter === "pending" ? "Actions" : "Decision" }}</th>
        </tr>
      </thead>

      <tbody>
        <tr v-for="request in requests" :key="request.id">
          <td>
            <div class="stacked">
              <strong>{{ request.studentName || "Unknown student" }}</strong>
              <span>{{ request.studentIdentifier || request.studentEmail }}</span>
            </div>
          </td>
          <td>
            <div class="stacked">
              <strong>{{ request.courseCode }}</strong>
              <span>{{ request.courseTitle }}</span>
            </div>
          </td>
          <td class="reason-cell">{{ request.reason }}</td>
          <td>{{ formatDate(request.createdAt) }}</td>
          <td>
            <div v-if="request.status === 'pending'" class="row-actions">
              <button type="button" class="approve-btn" @click="openDecision(request, 'approve')">Approve</button>
              <button type="button" class="reject-btn" @click="openDecision(request, 'reject')">Reject</button>
            </div>
            <div v-else class="stacked">
              <AppBadge :type="request.status === 'approved' ? 'success' : 'danger'">
                {{ request.status === "approved" ? "Approved" : "Rejected" }}
              </AppBadge>
              <span>{{ formatDate(request.decidedAt) }}</span>
              <span v-if="request.adminNote" class="admin-note">Note: {{ request.adminNote }}</span>
            </div>
          </td>
        </tr>

        <tr v-if="!loading && !requests.length">
          <td colspan="5" class="empty-row">{{ emptyText }}</td>
        </tr>
        <tr v-if="loading">
          <td colspan="5" class="empty-row">Loading requests...</td>
        </tr>
      </tbody>
    </AppTable>

    <AppModal v-model="decision.open">
      <form class="decision-form" @submit.prevent="submitDecision">
        <h2>{{ decision.type === "approve" ? "Approve request" : "Reject request" }}</h2>
        <p class="decision-summary">
          {{ decision.request?.studentName }} · {{ decision.request?.courseCode }} {{ decision.request?.courseTitle }}
        </p>
        <p class="decision-reason">"{{ decision.request?.reason }}"</p>
        <p class="decision-help">
          <template v-if="decision.type === 'approve'">
            The student will be removed from this course straight away and notified.
          </template>
          <template v-else>
            The student stays enrolled and will be notified.
          </template>
        </p>

        <label for="decision-note">Note to the student (optional)</label>
        <textarea
          id="decision-note"
          v-model="decision.note"
          rows="3"
          maxlength="1000"
          placeholder="Add a short note the student will see..."
        ></textarea>

        <p v-if="decision.error" class="decision-error">{{ decision.error }}</p>

        <div class="decision-actions">
          <button type="button" class="cancel-btn" @click="decision.open = false">Cancel</button>
          <button
            type="submit"
            :class="decision.type === 'approve' ? 'approve-btn' : 'reject-btn solid'"
            :disabled="decision.saving"
          >
            {{ decision.saving ? "Saving..." : decision.type === "approve" ? "Approve & Remove" : "Reject Request" }}
          </button>
        </div>
      </form>
    </AppModal>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import AppTable from "../../components/tables/AppTable.vue";
import AppBadge from "../../components/common/AppBadge.vue";
import AppModal from "../../components/common/AppModal.vue";
import { decideUnenrollRequest, getUnenrollRequests } from "../../api/unenroll.api";

const tabs = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const statusFilter = ref("pending");
const requests = ref([]);
const pendingCount = ref(0);
const loading = ref(false);
const message = ref("");
const messageIsError = ref(false);
const decision = reactive({ open: false, type: "approve", request: null, note: "", error: "", saving: false });

const emptyText = computed(() => {
  if (statusFilter.value === "pending") return "No pending requests.";
  return `No ${statusFilter.value} requests yet.`;
});

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function loadRequests() {
  loading.value = true;
  try {
    const res = await getUnenrollRequests(statusFilter.value);
    requests.value = res.data?.requests || [];
    pendingCount.value = res.data?.pendingCount || 0;
  } catch (err) {
    requests.value = [];
    messageIsError.value = true;
    message.value = err.response?.data?.error || "Could not load unenroll requests.";
  } finally {
    loading.value = false;
  }
}

function changeStatus(status) {
  statusFilter.value = status;
  message.value = "";
  loadRequests();
}

function openDecision(request, type) {
  Object.assign(decision, { open: true, type, request, note: "", error: "", saving: false });
}

async function submitDecision() {
  decision.saving = true;
  decision.error = "";
  try {
    const res = await decideUnenrollRequest(decision.request.id, decision.type, decision.note.trim());
    messageIsError.value = false;
    message.value = res.data?.message || "Saved.";
    decision.open = false;
    await loadRequests();
  } catch (err) {
    decision.error = err.response?.data?.error || "Could not save the decision. Please try again.";
    // Someone else may have decided it already; refresh so the list is current.
    if (err.response?.status === 409) loadRequests();
  } finally {
    decision.saving = false;
  }
}

onMounted(loadRequests);
</script>

<style scoped>
.page-header {
  margin-bottom: 22px;
}

.status-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 18px;
}

.status-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 16px;
  border: 1px solid #d5deeb;
  border-radius: 8px;
  background: #ffffff;
  color: #475569;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.status-tabs button.active {
  border-color: #16a34a;
  background: #f0fdf4;
  color: #15803d;
}

.tab-count {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: #16a34a;
  color: #ffffff;
  font-size: 11px;
}

.page-message {
  margin: 0 0 16px;
  color: #16a34a;
  font-size: 13.5px;
  font-weight: 700;
}

.page-message.error {
  color: #dc2626;
}

.stacked {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  padding: 10px 0;
}

.stacked strong {
  color: #1e293b;
  font-size: 13.5px;
  font-weight: 800;
}

.stacked span {
  color: #64748b;
  font-size: 12px;
}

.reason-cell {
  max-width: 340px;
  padding-top: 10px !important;
  padding-bottom: 10px !important;
  color: #334155 !important;
  line-height: 1.5;
  white-space: pre-wrap;
}

.admin-note {
  max-width: 220px;
  font-style: italic;
}

.row-actions {
  display: flex;
  gap: 8px;
}

.approve-btn,
.reject-btn,
.cancel-btn {
  height: 34px;
  padding: 0 14px;
  border-radius: 6px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.approve-btn {
  border: 1px solid #16a34a;
  background: #16a34a;
  color: #ffffff;
}

.reject-btn {
  border: 1px solid #dc2626;
  background: #ffffff;
  color: #dc2626;
}

.reject-btn.solid {
  background: #dc2626;
  color: #ffffff;
}

.cancel-btn {
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
}

.approve-btn:disabled,
.reject-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.empty-row {
  text-align: center;
  color: #94a3b8 !important;
}

.decision-form h2 {
  margin: 0 0 6px;
  color: #111827;
  font-size: 20px;
  font-weight: 800;
}

.decision-summary {
  margin: 0 0 12px;
  color: #334155;
  font-size: 14px;
  font-weight: 700;
}

.decision-reason {
  margin: 0 0 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: #f8fafc;
  color: #475569;
  font-size: 13.5px;
  line-height: 1.55;
  white-space: pre-wrap;
}

.decision-help {
  margin: 0 0 16px;
  color: #64748b;
  font-size: 13px;
}

.decision-form label {
  display: block;
  margin-bottom: 8px;
  color: #334155;
  font-size: 13px;
  font-weight: 700;
}

.decision-form textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  color: #0f172a;
  font: inherit;
  font-size: 14px;
  resize: vertical;
  outline: none;
}

.decision-form textarea:focus {
  border-color: #16a34a;
}

.decision-error {
  margin: 12px 0 0;
  color: #dc2626;
  font-size: 13px;
  font-weight: 600;
}

.decision-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
</style>
