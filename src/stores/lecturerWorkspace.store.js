import { defineStore } from "pinia";
import { useAuthStore } from "./auth.store";
import { 
  getCourseForumPosts, 
  createForumPost, 
  likeForumPost, 
  addForumComment, 
  deleteForumPost 
} from "../api/forum.api";
import {
  createAssignment as createAssignmentApi,
  getCourseAssignments,
  updateAssignment as updateAssignmentApi,
  deleteAssignment as deleteAssignmentApi,
  getSubmissions,
  gradeSubmission as gradeSubmissionApi,
} from "../api/assignment.api";

const STORAGE_KEY = "uniosun_lms_lecturer_workspace_v1";

const MOCK_STUDENTS_BY_COURSE = {
  "csc-112": [
    "CSC112001",
    "CSC112002",
    "CSC112003",
    "CSC112004",
    "CSC112005",
    "CSC112006",
    "CSC112007",
    "CSC112008",
    "CSC112009",
    "CSC112010",
    "CSC112011",
    "CSC112012",
  ],
  "csc-321": [
    "CSC321001",
    "CSC321002",
    "CSC321003",
    "CSC321004",
    "CSC321005",
    "CSC321006",
    "CSC321007",
    "CSC321008",
    "CSC321009",
  ],
  "csc-322": [
    "CSC322001",
    "CSC322002",
    "CSC322003",
    "CSC322004",
    "CSC322005",
    "CSC322006",
    "CSC322007",
    "CSC322008",
  ],
};

const defaultState = {
  assignments: [],
  discussions: [],
  gradeBook: [],
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : clone(defaultState);

    return {
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      discussions: Array.isArray(parsed.discussions) ? parsed.discussions : [],
      // Demo submissions had ids like "sub-<assignment>-<student>"; real ones come from the API.
      gradeBook: Array.isArray(parsed.gradeBook)
        ? parsed.gradeBook.filter((item) => !String(item.id).startsWith("sub-"))
        : [],
    };
  } catch {
    return clone(defaultState);
  }
}

function sanitizeText(value) {
  return String(value || "").replace(/[<>]/g, "").trim();
}

function sanitizeLongText(value) {
  return String(value || "").replace(/[<>]/g, "").trim().slice(0, 2000);
}

function getInitials(name) {
  return sanitizeText(name)
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function shuffle(items) {
  const list = [...items];

  for (let index = list.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [list[index], list[randomIndex]] = [list[randomIndex], list[index]];
  }

  return list;
}

function buildRandomGroups(students, groupSize) {
  const safeSize = Math.max(1, Number(groupSize) || 1);
  const shuffled = shuffle(students);
  const groups = [];

  for (let index = 0; index < shuffled.length; index += safeSize) {
    const members = shuffled.slice(index, index + safeSize);

    groups.push({
      id: `group-${groups.length + 1}-${Date.now()}`,
      name: `Group ${groups.length + 1}`,
      members,
    });
  }

  return groups;
}

function buildLastDigitGroups(students) {
  const buckets = {};

  students.forEach((student) => {
    const lastDigit = String(student).slice(-1);
    if (!buckets[lastDigit]) buckets[lastDigit] = [];
    buckets[lastDigit].push(student);
  });

  return Object.entries(buckets).map(([digit, members], index) => ({
    id: `group-digit-${digit}-${Date.now()}-${index}`,
    name: `Last Digit ${digit}`,
    members,
  }));
}

function formatSubmittedAt(value) {
  if (!value) return "";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Maps a submission from GET /assignments/:id/submissions to a gradebook row.
function mapApiSubmission(submission, assignment) {
  const group = submission.group;
  const leaderId = String(group?.leader?._id || group?.leader || "");
  const members = (group?.members || []).map((member) => ({
    name: member.name || "Student",
    matric: member.identifier || "",
    initials: getInitials(member.name || ""),
    leader: String(member._id) === leaderId,
  }));
  const hasScore = submission.score !== undefined && submission.score !== null;

  return {
    id: String(submission._id),
    assignmentId: String(assignment.id),
    courseId: assignment.courseId,
    groupId: group ? String(group._id) : "",
    studentName: group
      ? `Group ${group.code || ""}`.trim()
      : submission.student?.name || "Student",
    matricNo: group ? `${members.length} members` : submission.student?.identifier || "",
    members,
    submittedBy: group?.leader?.name || submission.student?.name || "",
    submittedAt: formatSubmittedAt(submission.submittedAt || submission.createdAt),
    status: hasScore ? "Graded" : "Submitted",
    score: hasScore ? submission.score : "",
    feedback: submission.feedback || "",
    fileName: submission.fileName || "",
    textAnswer: submission.textAnswer || "",
    viewUrl: submission.viewUrl || "",
    downloadUrl: submission.downloadUrl || "",
  };
}

function buildDefaultDiscussions(courseId) {
  return [
    {
      id: `disc-${courseId}-1`,
      courseId,
      authorId: "student-001",
      authorName: "Emeka B.",
      authorRole: "student",
      initials: "EB",
      type: "Question",
      targetType: "course",
      targetLabel: "Entire Course",
      body:
        "What’s the time complexity of QuickSort in the worst case, and when does it happen?",
      likes: 12,
      likedByCurrentLecturer: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
      timeLabel: "2d",
      replies: [
        {
          id: `reply-${courseId}-1`,
          authorId: "lec-001",
          authorName: "Dr. Folake Adesanya",
          authorRole: "lecturer",
          initials: "FA",
          body:
            "Worst case is O(n²) — happens when the pivot is always the min or max, such as sorted input with last element as pivot. Use randomized pivot selection to avoid this.",
          createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
          timeLabel: "1d",
        },
      ],
    },
    {
      id: `disc-${courseId}-2`,
      courseId,
      authorId: "student-002",
      authorName: "Bola Mogaji",
      authorRole: "student",
      initials: "BM",
      type: "Question",
      targetType: "course",
      targetLabel: "Entire Course",
      body:
        "Is it normal for binary addition to feel confusing at first? I got 3 wrong in the tutorial.",
      likes: 2,
      likedByCurrentLecturer: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
      timeLabel: "50m",
      replies: [],
    },
    {
      id: `disc-${courseId}-3`,
      courseId,
      authorId: "lec-001",
      authorName: "Dr. Folake Adesanya",
      authorRole: "lecturer",
      initials: "FA",
      type: "Announcement",
      targetType: "course",
      targetLabel: "Entire Course",
      body:
        "Please review the new lecture notes before our next class. We will discuss complexity analysis and common mistakes.",
      likes: 4,
      likedByCurrentLecturer: false,
      createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
      timeLabel: "18m",
      replies: [],
    },
  ];
}

export const useLecturerWorkspaceStore = defineStore("lecturerWorkspace", {
  state: () => loadState(),

  getters: {
    getAssignmentsByCourse: (state) => (courseId) => {
      const idStr = String(courseId || "");
      const norm = idStr.toUpperCase().replace(/\s+/g, "");
      return state.assignments.filter((item) => {
        const itemCId = String(item.courseId || "");
        const itemCCode = (item.courseCode || "").toUpperCase().replace(/\s+/g, "");
        return (
          itemCId === idStr ||
          (norm && itemCId.toUpperCase().replace(/\s+/g, "") === norm) ||
          (norm && itemCCode === norm)
        );
      });
    },

    getAssignmentById: (state) => (assignmentId) => {
      return state.assignments.find((item) => item.id === assignmentId);
    },

    getDiscussionsByCourse: (state) => (courseId) => {
      return state.discussions.filter(
        (item) => item.courseId === courseId
      );
    },

    getGradeBookByCourse: (state) => (courseId) => {
      return state.gradeBook.filter((item) => String(item.courseId) === String(courseId));
    },

    getSubmissionById: (state) => (submissionId) => {
      return state.gradeBook.find((item) => String(item.id) === String(submissionId));
    },

    getSubmissionsByAssignment: (state) => (assignmentId) => {
      return state.gradeBook.filter((item) => String(item.assignmentId) === String(assignmentId));
    },
  },

  actions: {
    persist() {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          assignments: this.assignments,
          discussions: this.discussions,
          gradeBook: this.gradeBook,
        })
      );
    },

    async fetchCourseForum(courseId) {
      try {
        const res = await getCourseForumPosts(courseId);
        if (res.data && res.data.success) {
          // Clear existing discussions for this course first to avoid duplicates
          this.discussions = this.discussions.filter(d => d.courseId !== courseId);
          
          const authStore = useAuthStore();
          const currentUserId = authStore.user?.id;

          const newDiscussions = res.data.posts.map(p => {
            const initials = p.author?.name ? p.author.name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase().slice(0, 2) : "AN";
            return {
              id: p._id,
              courseId: p.course,
              type: p.postType.charAt(0).toUpperCase() + p.postType.slice(1),
              body: p.content,
              title: p.title,
              authorName: p.author?.name || "Anonymous",
              authorRole: p.author?.role || "student",
              initials,
              timeLabel: new Date(p.createdAt).toLocaleDateString(),
              likes: p.likes?.length || 0,
              likedByCurrentLecturer: p.likes?.includes(currentUserId) || false,
              targetType: p.targetType || 'course',
              targetLabel: p.targetLabel || 'Entire Course',
              replies: p.comments ? p.comments.map(c => {
                const commentInitials = c.author?.name ? c.author.name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase().slice(0, 2) : "AN";
                return {
                  id: c._id,
                  authorName: c.author?.name || "Anonymous",
                  authorRole: c.author?.role || "student",
                  initials: commentInitials,
                  body: c.content,
                  timeLabel: new Date(c.createdAt).toLocaleDateString()
                };
              }) : []
            };
          });
          
          this.discussions.unshift(...newDiscussions);
          this.persist();
        }
      } catch (err) {
        console.error("Failed to fetch course forum:", err);
      }
    },

    async createDiscussionPost(payload) {
      const body = sanitizeLongText(payload.body);
      if (!body) return { success: false, message: "Post content is required." };
      const title = payload.title || sanitizeText(payload.body).slice(0, 50);

      try {
        const res = await createForumPost({
          courseId: payload.courseId,
          title,
          content: body,
          postType: (payload.type || "general").toLowerCase(),
          targetType: payload.targetType || 'course',
          targetLabel: payload.targetLabel || 'Entire Course'
        });

        if (res.data && res.data.success) {
          await this.fetchCourseForum(payload.courseId);
          return { success: true };
        }
        throw new Error("Failed to save post to backend.");
      } catch (err) {
        // Report the failure: a post kept only in this browser reaches nobody.
        return {
          success: false,
          message: err.response?.data?.error || "Your post could not be sent. Please try again.",
        };
      }
    },

    async toggleDiscussionLike(postId) {
      try {
        const res = await likeForumPost(postId);
        if (res.data && res.data.success) {
          const post = this.discussions.find(item => item.id === postId);
          if (post) {
            post.likedByCurrentLecturer = res.data.liked;
            post.likes = res.data.likesCount;
            this.persist();
          }
        }
      } catch (err) {
        console.error("Failed to toggle discussion like, falling back to local toggle:", err);
        const post = this.discussions.find(item => item.id === postId);
        if (post) {
          post.likedByCurrentLecturer = !post.likedByCurrentLecturer;
          post.likes = post.likedByCurrentLecturer ? post.likes + 1 : Math.max(0, post.likes - 1);
          this.persist();
        }
      }
    },

    async addDiscussionReply(postId, content) {
      if (!content) return { success: false, message: "Reply content is required." };
      const cleaned = sanitizeLongText(content);

      try {
        const res = await addForumComment(postId, { content: cleaned });
        if (res.data && res.data.success) {
          const comment = res.data.comment;
          const post = this.discussions.find(item => item.id === postId);
          if (post) {
            if (!post.replies) post.replies = [];
            const commentInitials = comment.author?.name ? comment.author.name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase().slice(0, 2) : "AN";
            
            post.replies.push({
              id: comment._id,
              authorName: comment.author?.name || "Anonymous",
              authorRole: comment.author?.role || "student",
              initials: commentInitials,
              body: comment.content,
              timeLabel: "Now"
            });
            this.persist();
          }
          return { success: true };
        }
        throw new Error("Failed to save reply comment to backend.");
      } catch (err) {
        return {
          success: false,
          message: err.response?.data?.error || "Your reply could not be sent. Please try again.",
        };
      }
    },

    async deleteDiscussionPost(postId) {
      try {
        const res = await deleteForumPost(postId);
        if (res.data && res.data.success) {
          this.discussions = this.discussions.filter(item => item.id !== postId);
          this.persist();
          return { success: true };
        }
        throw new Error("Failed to delete post from backend.");
      } catch (err) {
        console.warn("deleteDiscussionPost API failed, falling back to local delete:", err);
        this.discussions = this.discussions.filter(item => item.id !== postId);
        this.persist();
        return { success: true };
      }
    },

    async fetchAssignments(courseId) {
      if (!courseId) return;
      try {
        const res = await getCourseAssignments(courseId);
        if (res.data && res.data.success && Array.isArray(res.data.assignments)) {
          const fetched = res.data.assignments.map((a) => {
            return {
              id: a._id,
              _id: a._id,
              courseId: courseId,
              title: a.title,
              description: a.description,
              type: a.isGroupAssignment || a.type === "grouped" ? "grouped" : "individual",
              submissionType: a.submissionType || "File Upload",
              totalMarks: a.totalMarks || 20,
              dueDate: a.dueDate ? new Date(a.dueDate).toISOString().split("T")[0] : "",
              dueTime: a.dueTime || "23:59",
              groupMethod: a.groupMethod || "student_choose",
              groupSize: a.groupSize || 4,
              groups: [],
              status: a.status || "Published",
              createdAt: a.createdAt || new Date().toISOString(),
            };
          });

          const otherCoursesAssignments = this.assignments.filter(
            (item) => String(item.courseId) !== String(courseId)
          );
          const existingIds = new Set(fetched.map((f) => String(f.id)));
          const preservedLocal = this.assignments.filter(
            (item) => String(item.courseId) === String(courseId) && !existingIds.has(String(item.id))
          );

          this.assignments = [...fetched, ...preservedLocal, ...otherCoursesAssignments];
          this.persist();

          // The API only lists submissions to the assignment's creator; others are skipped.
          await Promise.allSettled(fetched.map((assignment) => this.fetchSubmissions(assignment.id)));
        }
      } catch (err) {
        console.warn("Failed to fetch lecturer assignments from backend:", err);
      }
    },

    async createAssignment(payload) {
      const courseId = sanitizeText(payload.courseId);
      const type = payload.type === "grouped" ? "grouped" : "individual";
      const groupMethod = sanitizeText(payload.groupMethod || "student_choose");
      const groupSize = Math.max(1, Number(payload.groupSize) || 1);
      const students = MOCK_STUDENTS_BY_COURSE[courseId] || [];

      let backendAssignment = null;
      try {
        const apiPayload = {
          course: courseId,
          courseId,
          title: sanitizeText(payload.title),
          description: sanitizeText(payload.description),
          dueDate: payload.dueDate
            ? `${payload.dueDate}T${payload.dueTime || "23:59"}:00`
            : new Date().toISOString(),
          dueTime: payload.dueTime || "23:59",
          type,
          isGroupAssignment: type === "grouped",
          groupMethod,
          groupSize,
          submissionType: sanitizeText(payload.submissionType || "File Upload"),
          totalMarks: Number(payload.totalMarks) || 20,
        };
        const res = await createAssignmentApi(apiPayload);
        if (res.data?.assignment) {
          backendAssignment = res.data.assignment;
        }
      } catch (err) {
        console.warn(
          "Backend createAssignment API error, saving locally:",
          err.response?.data?.error || err.message
        );
      }

      let groups = [];

      if (type === "grouped" && groupMethod === "system_auto") {
        groups = buildRandomGroups(students, groupSize);
      }

      if (type === "grouped" && groupMethod === "matric_last_digit") {
        groups = buildLastDigitGroups(students);
      }

      if (type === "grouped" && groupMethod === "student_choose") {
        groups = [
          {
            id: `group-open-${Date.now()}`,
            name: "Students will choose groups",
            members: students.slice(0, groupSize),
          },
        ];
      }

      const assignedId = backendAssignment?._id || `ass-${Date.now()}`;
      const assignment = {
        id: assignedId,
        _id: assignedId,
        courseId,
        courseCode: payload.courseCode || courseId,
        title: sanitizeText(payload.title),
        description: sanitizeText(payload.description),
        type,
        submissionType: sanitizeText(payload.submissionType || "File Upload"),
        totalMarks: Number(payload.totalMarks) || 20,
        dueDate: sanitizeText(payload.dueDate),
        dueTime: sanitizeText(payload.dueTime),
        groupMethod,
        groupSize,
        groups,
        status: sanitizeText(payload.status || "Published"),
        createdAt: new Date().toISOString(),
      };

      this.assignments.unshift(assignment);
      this.persist();

      // Sync directly to student storage in the browser
      try {
        const studentStoreKey = "uniosun_lms_student_v1";
        const studentData = JSON.parse(localStorage.getItem(studentStoreKey) || "{}");
        if (studentData && Array.isArray(studentData.assignments)) {
          const mappedForStudent = {
            id: assignedId,
            _id: assignedId,
            courseId: courseId,
            courseCode: payload.courseCode || courseId,
            title: assignment.title,
            due: assignment.dueDate || "Not set",
            maxScore: assignment.totalMarks,
            score: "",
            status: "Due today",
            type: type === "grouped" ? "group" : "individual",
            groupMode: groupMethod,
            studentGroupStatus: "none",
            groupId: "",
            inviteCode: "",
            isLeader: false,
            instructions: assignment.description,
            fileTypes: "PDF, DOCX",
            maxSize: "10 MB",
            comments: "",
            submittedFileName: "",
            feedback: "",
          };
          const alreadyExists = studentData.assignments.some(
            (a) => String(a.id) === String(assignedId)
          );
          if (!alreadyExists) {
            studentData.assignments.unshift(mappedForStudent);
            localStorage.setItem(studentStoreKey, JSON.stringify(studentData));
          }
        }
      } catch (e) {
        console.warn("Could not sync assignment to student local storage:", e);
      }

      return assignment;
    },

    async updateAssignment(assignmentId, payload) {
      const index = this.assignments.findIndex((item) => String(item.id) === String(assignmentId));

      if (index === -1) {
        return { success: false, message: "Assignment not found." };
      }

      const existing = this.assignments[index];
      const type = payload.type === "grouped" ? "grouped" : "individual";
      const groupMethod = sanitizeText(payload.groupMethod || existing.groupMethod);
      const groupSize = Math.max(1, Number(payload.groupSize) || 1);
      const students = MOCK_STUDENTS_BY_COURSE[existing.courseId] || [];

      try {
        await updateAssignmentApi(assignmentId, {
          title: sanitizeText(payload.title),
          description: sanitizeText(payload.description),
          dueDate: payload.dueDate
            ? `${payload.dueDate}T${payload.dueTime || "23:59"}:00`
            : undefined,
          dueTime: payload.dueTime || "23:59",
          type,
          isGroupAssignment: type === "grouped",
          groupMethod,
          groupSize,
          submissionType: sanitizeText(payload.submissionType || "File Upload"),
          totalMarks: Number(payload.totalMarks) || 20,
        });
      } catch (err) {
        console.warn("Backend updateAssignment failed, continuing local update:", err.message);
      }

      let groups = existing.groups || [];

      if (type === "individual") {
        groups = [];
      }

      if (type === "grouped" && groupMethod === "system_auto") {
        groups = buildRandomGroups(students, groupSize);
      }

      if (type === "grouped" && groupMethod === "matric_last_digit") {
        groups = buildLastDigitGroups(students);
      }

      if (type === "grouped" && groupMethod === "student_choose") {
        groups = [
          {
            id: `group-open-${Date.now()}`,
            name: "Students will choose groups",
            members: students.slice(0, groupSize),
          },
        ];
      }

      const updated = {
        ...existing,
        title: sanitizeText(payload.title),
        description: sanitizeText(payload.description),
        type,
        submissionType: sanitizeText(payload.submissionType),
        totalMarks: Number(payload.totalMarks) || 20,
        dueDate: sanitizeText(payload.dueDate),
        dueTime: sanitizeText(payload.dueTime),
        groupMethod,
        groupSize,
        groups,
        updatedAt: new Date().toISOString(),
      };

      this.assignments.splice(index, 1, updated);

      this.persist();

      try {
        const studentStoreKey = "uniosun_lms_student_v1";
        const studentData = JSON.parse(localStorage.getItem(studentStoreKey) || "{}");
        if (studentData && Array.isArray(studentData.assignments)) {
          const sIndex = studentData.assignments.findIndex((a) => String(a.id) === String(assignmentId));
          if (sIndex !== -1) {
            studentData.assignments[sIndex] = {
              ...studentData.assignments[sIndex],
              title: updated.title,
              instructions: updated.description,
              due: updated.dueDate || "Not set",
              maxScore: updated.totalMarks,
              type: type === "grouped" ? "group" : "individual",
            };
            localStorage.setItem(studentStoreKey, JSON.stringify(studentData));
          }
        }
      } catch (e) {
        console.warn("Could not sync assignment update to student local storage:", e);
      }

      return { success: true, assignment: updated };
    },

    async deleteAssignment(assignmentId) {
      try {
        await deleteAssignmentApi(assignmentId);
      } catch (err) {
        console.warn("Backend deleteAssignment failed, continuing local delete:", err.message);
      }

      this.assignments = this.assignments.filter((item) => String(item.id) !== String(assignmentId));
      this.gradeBook = this.gradeBook.filter(
        (item) => String(item.assignmentId) !== String(assignmentId)
      );
      this.persist();

      try {
        const studentStoreKey = "uniosun_lms_student_v1";
        const studentData = JSON.parse(localStorage.getItem(studentStoreKey) || "{}");
        if (studentData && Array.isArray(studentData.assignments)) {
          studentData.assignments = studentData.assignments.filter((a) => String(a.id) !== String(assignmentId));
          localStorage.setItem(studentStoreKey, JSON.stringify(studentData));
        }
      } catch (e) {
        console.warn("Could not sync assignment deletion to student local storage:", e);
      }
    },

    async fetchSubmissions(assignmentId) {
      const assignment = this.assignments.find((item) => String(item.id) === String(assignmentId));
      if (!assignment) return;

      const res = await getSubmissions(assignmentId);
      const rows = (res.data?.submissions || []).map((submission) =>
        mapApiSubmission(submission, assignment)
      );

      this.gradeBook = [
        ...rows,
        ...this.gradeBook.filter((item) => String(item.assignmentId) !== String(assignmentId)),
      ];
      this.persist();
    },

    async gradeSubmission(submissionId, payload) {
      const index = this.gradeBook.findIndex((item) => String(item.id) === String(submissionId));
      if (index === -1) {
        return { success: false, message: "Submission not found." };
      }

      const score = Number(payload.score);
      if (!Number.isFinite(score)) {
        return { success: false, message: "Enter a valid score." };
      }
      const feedback = sanitizeText(payload.feedback);

      try {
        await gradeSubmissionApi(submissionId, { score, feedback });
      } catch (err) {
        return {
          success: false,
          message: err.response?.data?.error || "Could not save the grade. Please try again.",
        };
      }

      // A group hands in one submission, so this one row covers every member.
      this.gradeBook.splice(index, 1, {
        ...this.gradeBook[index],
        score,
        feedback,
        status: "Graded",
        gradedAt: new Date().toISOString(),
      });
      this.persist();

      return { success: true };
    },
  },
});