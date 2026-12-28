/**
 * Centralized REST API Endpoint Constants
 * Maps directly to Java Spring Boot REST Controllers
 */
export const API_ENDPOINTS = {
  AUTH: {
    SIGNUP: '/signUp',
    LOGIN: '/auth/login',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
    GENERATE_PASSWORD_RESET_OTP: '/auth/generatePasswordResetOtp',
    VERIFY_PASSWORD_RESET_OTP: '/auth/verifyPasswordResetOtp',
  },
  REFERENCE: {
    BASE: '/referenceLibrary',
    GROUP_CODES: '/referenceLibrary/refGroupCode/list',
    GROUP: (refGroupCode: string) =>
      `/referenceLibrary/refGroupCode/${encodeURIComponent(refGroupCode)}`,
    ITEM: (refGroupCode: string, refCode: string) =>
      `/referenceLibrary/refGroupCode/${encodeURIComponent(refGroupCode)}/refCode/${encodeURIComponent(refCode)}`,
  },
  COMPANY: {
    BASE: '/company',
    LIST: '/company/list',
    DETAILS: (id: string | number) => `/company/${id}`,
    EXAMS: (companyId: number) => `/company/${companyId}/exams/list`,
    EXAM_DETAILS: (examId: string | number) => `/company/exams/${examId}`,
    EXPERIENCE_LIST: '/company/exam/experience/list',
    EXPERIENCE_SAVE: '/company/exam/experience',
    ADMIN_BASE: '/admin/company',
    ADMIN_ROLE: '/admin/companyRole',
    ADMIN_EXAM_SECTION: '/admin/examSection',
    ADMIN_EXAM: '/admin/companyExam',
    DELETE_COMPANY: (id: string | number) => `/admin/company/${encodeURIComponent(String(id))}`,
    DELETE_EXAM: (id: number) => `/admin/companyExam/${id}`,
    DELETE_SECTION: (id: number) => `/admin/examSection/${id}`,
    DELETE_ROLE: (id: number) => `/admin/companyRole/${id}`,
  },
  QUESTION: {
    BASE: '/question',
    DETAILS: (id: string | number) => `/question/${id}`,
    TEST_CASES: (id: string | number) => `/question/${id}/testCases`,
  },
  PROBLEMS: {
    LIST: '/questions',
  },
  USER: {
    BOOKMARK: (userId: string | number, questionId: string | number) =>
      `/users/${userId}/questions/${questionId}/bookmark`,
    BOOKMARKS: (userId: string | number) => `/users/${userId}/questions/bookmarks`,
    SUBMITTED_QUESTIONS: (userId: string | number) => `/${userId}/getSubmiteedQuestionIds`,
    ATTEMPTED_QUESTIONS: (userId: string | number) => `/${userId}/getAPttemptedQuestionIds`,
    QUESTION_SUBMISSIONS: (userId: string | number, questionId: string | number) =>
      `/${userId}/question/${questionId}/getSubmissions`,
    USER_INFO: (userId: string | number) => `/userInfo/${userId}`,
    THEME: (userId: string | number, isDarkTheme: boolean) =>
      `/${encodeURIComponent(String(userId))}/theme/${isDarkTheme}`,
    GET_THEME: (userId: string | number) =>
      `/${encodeURIComponent(String(userId))}/getTheme`,
  },
  LANGUAGE: {
    BASE: '/language',
    DETAILS: (id: string | number) => `/language/${id}`,
  },
  EXECUTION: {
    USER_RUN: '/runCode',
    USER_SUBMIT: '/submitCode',
    ADMIN_RUN: '/admin/testCode',
    ADMIN_SUBMIT: '/admin/submitCode',
  },
  INSTITUTION: {
    ADMIN: {
      BASE: '/admin/institutions',
      DETAILS: (id: string | number) => `/admin/institutions/${id}`,
      STATUS: (id: string | number) => `/admin/institutions/${id}/status`,
    },
    PUBLIC: {
      SEARCH: '/institutions/search',
      DETAILS: (id: string | number) => `/institutions/${id}`,
    },
  },
  MCQ: {
    LIST: '/mcq',
    DETAILS: (id: string | number) => `/mcq/${id}`,
    ADMIN_SAVE: '/admin/mcq',
    ADMIN_DELETE: (id: string | number) => `/admin/mcq/${id}`,
  },
  LEARNING_SHEET: {
    LIST: '/user/learningSheets',
      DETAILS: (sheetId: string | number) => `/user/learningSheets/${sheetId}`,
    SECTIONS: (sheetId: string | number) => `/user/learningSheets/${sheetId}/sections`,
    SECTION_QUESTIONS: (sectionId: string | number) =>
      `/user/learningSheet/section/${sectionId}/questions`,
    ADMIN_SAVE: '/admin/learningSheet',
    ADMIN_SECTION_SAVE: '/admin/learningSheet/section',
    ADMIN_SECTION_DELETE: (sectionId: string | number) =>
      `/admin/learningSheet/section/${sectionId}`,
    ADMIN_QUESTION_SAVE: '/admin/learningSheet/question',
    ADMIN_QUESTION_DELETE: (sectionId: string | number, linkId: string | number) =>
      `/admin/learningSheet/section/${sectionId}/question/${linkId}`,
  },
} as const;
