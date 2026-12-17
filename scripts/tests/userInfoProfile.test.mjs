import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

// Loader hook to resolve extensionless imports and mock apiClient
const loaderCode = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'axios') {
    return {
      shortCircuit: true,
      url: 'data:text/javascript,' + encodeURIComponent('export default { create: () => ({ interceptors: { request: { use: () => {} }, response: { use: () => {} } }, get: async () => ({}), post: async () => ({}), put: async () => ({}), patch: async () => ({}) }), isCancel: () => false }; export const AxiosInstance = {}; export const AxiosResponse = {}; export const InternalAxiosRequestConfig = {}; export const isCancel = () => false;')
    };
  }
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return await nextResolve(specifier + '.ts', context);
    }
    throw err;
  }
}
`;

register('data:text/javascript,' + encodeURIComponent(loaderCode), pathToFileURL('./'));

const { API_ENDPOINTS } = await import('../../src/core/api/endpoints.ts');
const { profileService } = await import('../../src/services/profileService.ts');
const { companyService } = await import('../../src/services/companyService.ts');
const { resolveCompanyExamRequestIdentity } = await import(
  '../../src/features/companies/utils/companyExamRequest.ts'
);
const { adminCompanyService } = await import('../../src/services/admin/adminCompanyService.ts');
const { apiClient } = await import('../../src/core/api/apiClient.ts');
const { tokenStorage } = await import('../../src/core/security/tokenStorage.ts');

describe('company recruitment-exam request identity', () => {
  it('waits during the initial company catalog load', () => {
    assert.deepEqual(resolveCompanyExamRequestIdentity(null), { status: 'waiting' });
  });

  it('becomes ready only after delayed catalog resolution supplies a numeric backend ID', () => {
    const beforeCatalogResolution = resolveCompanyExamRequestIdentity(null);
    const afterCatalogResolution = resolveCompanyExamRequestIdentity({ id: '12' });

    assert.equal(beforeCatalogResolution.status, 'waiting');
    assert.deepEqual(afterCatalogResolution, { status: 'ready', companyId: 12 });
  });

  it('does not retain a stale ID across route changes', () => {
    const firstRoute = resolveCompanyExamRequestIdentity({ id: 12 });
    const routeTransition = resolveCompanyExamRequestIdentity(null);
    const secondRoute = resolveCompanyExamRequestIdentity({ id: 27 });

    assert.deepEqual(firstRoute, { status: 'ready', companyId: 12 });
    assert.deepEqual(routeTransition, { status: 'waiting' });
    assert.deepEqual(secondRoute, { status: 'ready', companyId: 27 });
  });

  it('rejects invalid company records instead of treating a slug as an API ID', () => {
    for (const id of ['tcs', '', 0, -1, 1.5, Number.NaN]) {
      const identity = resolveCompanyExamRequestIdentity({ id });
      assert.equal(identity.status, 'invalid');
      assert.match(identity.error, /valid numeric ID/);
    }
  });
});

describe('BATCH-11: User Info & Profile API Contracts (GET/POST /userInfo/{userId})', () => {
  it('API_ENDPOINTS: accurately defines USER_INFO parameterized endpoint', () => {
    assert.equal(API_ENDPOINTS.USER.USER_INFO(68), '/userInfo/68');
    assert.equal(API_ENDPOINTS.USER.USER_INFO('101'), '/userInfo/101');
    assert.equal(API_ENDPOINTS.USER.GET_THEME(89), '/89/getTheme');
    assert.equal(API_ENDPOINTS.USER.THEME(89, false), '/89/theme/false');
  });

  describe('profileService theme preference', () => {
    it('gets the backend-owned preference through the protected shared client', async () => {
      let capturedUrl = '';
      apiClient.get = async (url) => {
        capturedUrl = url;
        return { statusCode: 200, message: 'Theme preference retrieved successfully', data: { isDarkTheme: true }, errors: null };
      };

      const result = await profileService.getThemePreference(89);
      assert.equal(capturedUrl, '/89/getTheme');
      assert.deepEqual(result.data, { isDarkTheme: true });
    });

    it('saves only the boolean path value and never places credentials in a body', async () => {
      let capturedUrl = '';
      let capturedBody = 'unexpected';
      apiClient.post = async (url, body) => {
        capturedUrl = url;
        capturedBody = body;
        return { statusCode: 200, message: 'Theme preference updated successfully', data: { isDarkTheme: false }, errors: null };
      };

      const result = await profileService.saveThemePreference(89, false);
      assert.equal(capturedUrl, '/89/theme/false');
      assert.equal(capturedBody, undefined);
      assert.deepEqual(result.data, { isDarkTheme: false });
    });

    it('rejects an invalid account ID or malformed success payload', async () => {
      await assert.rejects(() => profileService.getThemePreference('invalid'));
      apiClient.get = async () => ({ statusCode: 200, data: { isDarkTheme: 'true' } });
      await assert.rejects(() => profileService.getThemePreference(89), /Unexpected theme preference response format/);
    });
  });

  describe('profileService.getUserInfo', () => {
    it('handles "User profile not created yet" response with null data', async () => {
      let capturedUrl = '';
      apiClient.get = async (url) => {
        capturedUrl = url;
        return {
          statusCode: 200,
          message: 'User profile not created yet',
          data: null,
          errors: null,
          timestamp: '2026-10-12T23:24:27.0387946',
        };
      };

      const res = await profileService.getUserInfo(68);
      assert.equal(capturedUrl, '/userInfo/68');
      assert.equal(res.statusCode, 200);
      assert.equal(res.data, null);
      assert.equal(res.message, 'User profile not created yet');
    });

    it('handles existing user profile with academic details', async () => {
      let capturedUrl = '';
      apiClient.get = async (url) => {
        capturedUrl = url;
        return {
          statusCode: 200,
          message: 'User profile fetched successfully',
          data: {
            id: 1,
            userId: 68,
            regNumber: '22CS101',
            joinedYear: 2022,
            passedOutYear: 2026,
            college: 'ABC Engineering College',
            bio: 'Java developer and coding enthusiast',
          },
          errors: null,
          timestamp: '2026-10-12T23:29:58.3679181',
        };
      };

      const res = await profileService.getUserInfo(68);
      assert.equal(capturedUrl, '/userInfo/68');
      assert.equal(res.statusCode, 200);
      assert.equal(res.data.id, 1);
      assert.equal(res.data.userId, 68);
      assert.equal(res.data.regNumber, '22CS101');
      assert.equal(res.data.joinedYear, 2022);
      assert.equal(res.data.passedOutYear, 2026);
      assert.equal(res.data.college, 'ABC Engineering College');
      assert.equal(res.data.bio, 'Java developer and coding enthusiast');
    });

    it('normalizes the current collegeName and personal-detail response fields', async () => {
      apiClient.get = async () => ({
        statusCode: 200,
        message: 'User profile fetched successfully',
        data: {
          id: 1,
          userId: 89,
          firstName: 'connecttocodetechsolutions',
          lastName: null,
          regNumber: '192G1A0497',
          joinedYear: 2024,
          passedOutYear: 2028,
          collegeName: 'Anantha Lakshmi Institute of Technology & Sciences',
          collegeId: 2250,
          bio: 'just for test',
          gender: {
            id: 102,
            refGroupCode: 'GENDER',
            refCode: 'MALE',
            refName: 'Male',
            isActive: true,
          },
          dob: '2002-01-14',
        },
      });

      const res = await profileService.getUserInfo(89);
      assert.equal(res.data.college, 'Anantha Lakshmi Institute of Technology & Sciences');
      assert.equal(res.data.collegeId, 2250);
      assert.equal(res.data.gender.refName, 'Male');
      assert.equal(res.data.dob, '2002-01-14');
    });

    it('scopes a valid profile response to the requested user when userId is omitted', async () => {
      apiClient.get = async () => ({
        statusCode: 200,
        data: {
          id: 7,
          regNumber: 'C2C-89',
          joinedYear: 2022,
          passedOutYear: 2026,
          college: 'Example College',
          bio: '',
        },
      });

      const res = await profileService.getUserInfo(89);
      assert.equal(res.data.userId, 89);
    });

    it('rejects a profile record returned for a different user', async () => {
      apiClient.get = async () => ({
        statusCode: 200,
        data: {
          id: 7,
          userId: 90,
          regNumber: 'C2C-89',
          joinedYear: 2022,
          passedOutYear: 2026,
          college: 'Example College',
          bio: '',
        },
      });

      await assert.rejects(() => profileService.getUserInfo(89), /Unexpected user profile response format/);
    });
  });

  describe('profileService.saveUserInfo', () => {
    it('sends POST /userInfo/{userId} with academic details payload', async () => {
      let capturedUrl = '';
      let capturedPayload = null;

      apiClient.post = async (url, payload) => {
        capturedUrl = url;
        capturedPayload = payload;
        return {
          statusCode: 200,
          message: 'User profile saved successfully',
          data: {
            ...payload,
            id: 1,
            userId: 68,
          },
          errors: null,
          timestamp: '2026-10-12T23:26:59.6955885',
        };
      };

      const payload = {
        regNumber: '22CS101',
        joinedYear: 2022,
        passedOutYear: 2026,
        college: 'ABC Engineering College',
        bio: 'Java developer and coding enthusiast',
      };

      tokenStorage.setAccessToken('mock_session_jwt_token_123');
      const res = await profileService.saveUserInfo(68, payload);
      assert.equal(capturedUrl, '/userInfo/68');
      assert.equal(capturedPayload.userId, 68);
      assert.equal(capturedPayload.regNumber, '22CS101');
      assert.equal(capturedPayload.college, 'ABC Engineering College');
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.data.id, 1);
      assert.equal(res.data.regNumber, '22CS101');
      assert.equal(res.data.college, 'ABC Engineering College');
    });

    it('resolves existing record id from GET /userInfo/{userId} when payload id is null', async () => {
      let capturedGetUrl = '';
      let capturedPostUrl = '';
      let capturedPostPayload = null;

      apiClient.get = async (url) => {
        capturedGetUrl = url;
        return {
          statusCode: 200,
          message: 'User profile fetched successfully',
          data: {
            id: 1,
            userId: 89,
            firstName: 'connecttocodetechsolutions',
            lastName: null,
            regNumber: '192G1A0497',
            joinedYear: 2024,
            passedOutYear: 2028,
            college: 'Anantha Lakshmi Institute of Technology & Sciences',
            bio: 'just for test',
          },
          errors: null,
        };
      };

      apiClient.post = async (url, payload) => {
        capturedPostUrl = url;
        capturedPostPayload = payload;
        return {
          statusCode: 200,
          message: 'User profile saved successfully',
          data: {
            ...payload,
            id: payload.id,
            userId: 89,
          },
          errors: null,
        };
      };

      const payload = {
        id: null,
        userId: 89,
        regNumber: '192G1A0497',
        joinedYear: 2024,
        passedOutYear: 2028,
        college: 'Anantha Lakshmi Institute of Technology & Sciences',
        bio: 'just for test',
      };

      const res = await profileService.saveUserInfo(89, payload);
      assert.equal(capturedGetUrl, '/userInfo/89');
      assert.equal(capturedPostUrl, '/userInfo/89');
      assert.equal(capturedPostPayload.id, 1, 'id in POST payload must resolve to existing record id from GET');
      assert.equal(res.data.id, 1);
    });

    it('sends only the established user-info DTO fields', async () => {
      let capturedUrl = '';
      let capturedPayload = null;

      apiClient.get = async () => ({
        statusCode: 200,
        message: 'User profile not created yet',
        data: null,
        errors: null,
      });

      apiClient.post = async (url, payload) => {
        capturedUrl = url;
        capturedPayload = payload;
        return {
          statusCode: 200,
          message: 'User profile saved successfully',
          data: {
            id: 1,
            userId: 89,
            regNumber: '192G1A0497',
            joinedYear: 2024,
            passedOutYear: 2028,
            college: 'Anantha Lakshmi Institute of Technology & Sciences',
            bio: 'just for test',
          },
          errors: null,
          timestamp: '2026-10-22T14:56:51.2029399',
        };
      };

      const payload = {
        id: null,
        userId: 89,
        regNumber: '192G1A0497',
        joinedYear: 2024,
        passedOutYear: 2028,
        college: 'Anantha Lakshmi Institute of Technology & Sciences',
        bio: 'just for test',
      };

      tokenStorage.setAccessToken('sample_access_jwt_token_xyz');
      const res = await profileService.saveUserInfo(89, payload);

      assert.equal(capturedUrl, '/userInfo/89');
      assert.equal(capturedPayload.id, null);
      assert.equal(capturedPayload.userId, 89);
      assert.equal(capturedPayload.regNumber, '192G1A0497');
      assert.equal(capturedPayload.joinedYear, 2024);
      assert.equal(capturedPayload.passedOutYear, 2028);
      assert.equal(capturedPayload.college, 'Anantha Lakshmi Institute of Technology & Sciences');
      assert.equal(capturedPayload.bio, 'just for test');
      assert.deepEqual(Object.keys(capturedPayload).sort(), [
        'bio', 'college', 'id', 'joinedYear', 'passedOutYear', 'regNumber', 'userId',
      ]);
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.data.id, 1);
      assert.equal(res.data.college, 'Anantha Lakshmi Institute of Technology & Sciences');
    });

    it('preserves selected college and personal-detail fields for the current save contract', async () => {
      let capturedPayload = null;
      apiClient.post = async (_url, payload) => {
        capturedPayload = payload;
        return {
          statusCode: 200,
          data: {
            ...payload,
            id: 1,
            collegeName: payload.college,
          },
        };
      };

      await profileService.saveUserInfo(89, {
        id: null,
        userId: 89,
        regNumber: '192G1A0497',
        joinedYear: 2024,
        passedOutYear: 2028,
        college: 'Anantha Lakshmi Institute of Technology & Sciences',
        collegeId: 2250,
        bio: 'just for test',
        gender: { id: 102, refGroupCode: 'GENDER', refCode: 'MALE', refName: 'Male', isActive: true },
        dob: '2002-01-14',
      });

      assert.equal(capturedPayload.collegeId, 2250);
      assert.deepEqual(capturedPayload.gender, { id: 102, refGroupCode: 'GENDER', refCode: 'MALE', refName: 'Male', isActive: true });
      assert.equal(capturedPayload.dob, '2002-01-14');
      assert.equal(capturedPayload.jwtToken, undefined);
    });

    it('transmits updated personal and academic fields including firstName and lastName', async () => {
      let capturedPayload = null;
      apiClient.post = async (_url, payload) => {
        capturedPayload = payload;
        return {
          statusCode: 200,
          message: 'User profile saved successfully',
          data: {
            ...payload,
            id: 4,
            collegeName: payload.college,
          },
        };
      };

      await profileService.saveUserInfo(1, {
        id: 4,
        userId: 1,
        firstName: 'Uday',
        lastName: 'Kumar',
        regNumber: '231FA07084',
        joinedYear: 2023,
        passedOutYear: 2027,
        college: 'Master (Vignan) Degree College',
        collegeName: 'Master (Vignan) Degree College',
        collegeId: 27955,
        bio: 'Passionate developer exploring Connect2Code',
        gender: { id: 102, refGroupCode: 'GENDER', refCode: 'MALE', refName: 'Male', isActive: true },
        dob: '2002-05-15',
      });

      assert.equal(capturedPayload.userId, 1);
      assert.equal(capturedPayload.firstName, 'Uday');
      assert.equal(capturedPayload.lastName, 'Kumar');
      assert.equal(capturedPayload.regNumber, '231FA07084');
      assert.equal(capturedPayload.college, 'Master (Vignan) Degree College');
      assert.equal(capturedPayload.collegeName, 'Master (Vignan) Degree College');
      assert.equal(capturedPayload.collegeId, 27955);
      assert.equal(capturedPayload.dob, '2002-05-15');
      assert.equal(capturedPayload.gender?.id, 102);
    });
  });

  describe('Business-only payloads across authenticated API services', () => {
    const TEST_TOKEN = 'verified_access_jwt_token_999';

    it('companyService.getCompaniesPaginated sends only business fields before interception', async () => {
      let capturedPayload = null;
      apiClient.post = async (url, payload) => {
        capturedPayload = payload;
        return { statusCode: 200, message: 'Success', data: { content: [], pageNumber: 0, pageSize: 10, totalElements: 0, totalPages: 0 } };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      await companyService.getCompaniesPaginated({ pageNumber: 0, pageSize: 10 });
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
    });

    it('companyService.getCompanyExamsList leaves authentication to apiClient', async () => {
      let capturedUrl = '';
      let capturedPayload = null;
      apiClient.post = async (url, payload) => {
        capturedUrl = url;
        capturedPayload = payload;
        return { statusCode: 200, message: 'Success', data: { content: [], pageNumber: 0, pageSize: 20, totalElements: 0, totalPages: 0 } };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      await companyService.getCompanyExamsList(12);
      assert.equal(capturedUrl, '/company/12/exams/list');
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
    });

    it('companyService rejects slug and invalid IDs before making a request', async () => {
      let requestCount = 0;
      apiClient.post = async () => {
        requestCount += 1;
        throw new Error('network should not be reached');
      };

      for (const companyId of ['tcs', '', 0, -1, 1.5, Number.NaN]) {
        await assert.rejects(
          () => companyService.getCompanyExamsList(companyId),
          /Company ID must be a positive integer/
        );
      }
      assert.equal(requestCount, 0);
    });

    it('companyService preserves an API failure for the page error state', async () => {
      apiClient.post = async (url) => {
        assert.equal(url, '/company/12/exams/list');
        throw new Error('Recruitment exams unavailable');
      };

      await assert.rejects(
        () => companyService.getCompanyExamsList(12),
        /Recruitment exams unavailable/
      );
    });

    it('adminCompanyService reads through the shared company service without injecting credentials', async () => {
      let capturedPayload = null;
      apiClient.post = async (url, payload) => {
        capturedPayload = payload;
        return { statusCode: 200, message: 'Success', data: { content: [], pageNumber: 0, pageSize: 100, totalElements: 0, totalPages: 0 } };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      await adminCompanyService.getCompanies();
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
    });

    it('adminCompanyService.saveOrUpdateCompany leaves authentication to apiClient', async () => {
      let capturedPayload = null;
      apiClient.post = async (url, payload) => {
        capturedPayload = payload;
        return { statusCode: 200, message: 'Success', data: {} };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      await adminCompanyService.saveOrUpdateCompany({ id: 5, name: 'Microsoft' });
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
    });

    it('adminCompanyService.saveOrUpdateCompanyRole leaves authentication to apiClient', async () => {
      let capturedPayload = null;
      apiClient.post = async (url, payload) => {
        capturedPayload = payload;
        return { statusCode: 200, message: 'Success', data: {} };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      await adminCompanyService.saveOrUpdateCompanyRole({
        id: null,
        companyExamId: 10,
        roleName: 'SDE-1',
        roleCode: 'SDE1',
        salary: '15 LPA',
        description: 'Software Engineer',
      });
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
    });

    it('adminCompanyService.saveOrUpdateExamSection requires API reference IDs and leaves authentication to apiClient', async () => {
      let capturedPayload = null;
      apiClient.post = async (url, payload) => {
        capturedPayload = payload;
        return { statusCode: 200, message: 'Success', data: {} };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      await adminCompanyService.saveOrUpdateExamSection({
        id: null,
        companyExamId: 10,
        sectionName: 'Coding Round',
        sectionTypeId: 501,
      });
      assert.deepEqual(capturedPayload.sectionType, { id: 501 });
      await adminCompanyService.saveOrUpdateExamSection({
        id: null,
        companyExamId: 10,
        parentSectionId: 42,
        sectionName: 'SQL Subsection',
        sectionTypeId: 502,
        questionTypeId: 601,
      });
      assert.equal(capturedPayload.companyExamId, 10);
      assert.equal(capturedPayload.parentSectionId, 42);
      assert.deepEqual(capturedPayload.sectionType, { id: 502 });
      assert.deepEqual(capturedPayload.questionType, { id: 601 });
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
    });

    it('adminCompanyService.saveOrUpdateCompanyExam leaves authentication to apiClient', async () => {
      let capturedPayload = null;
      apiClient.post = async (url, payload) => {
        capturedPayload = payload;
        return { statusCode: 200, message: 'Success', data: {} };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      await adminCompanyService.saveOrUpdateCompanyExam({
        id: null,
        companyId: 2,
        examName: 'Infosys SP',
        year: 2026,
        description: 'Specialist Programmer',
        totalDurationMinutes: 180,
        totalQuestions: 3,
        totalMarks: 100,
      });
      assert.equal(capturedPayload.jwtToken, undefined);
      assert.equal(capturedPayload.token, undefined);
      assert.equal(capturedPayload.jwttoken, undefined);
    });

    it('adminCompanyService delete methods target /admin routes without bodies and leave auth to apiClient', async () => {
      const originalDelete = apiClient.delete;
      const calls = [];
      apiClient.delete = async (...args) => {
        calls.push(args);
        return { statusCode: 200, message: 'Deleted', data: null };
      };
      tokenStorage.setAccessToken(TEST_TOKEN);

      try {
        await adminCompanyService.deleteCompany(7);
        await adminCompanyService.deleteCompanyExam(12);
        await adminCompanyService.deleteExamSection(42);
        await adminCompanyService.deleteCompanyRole(9);
        assert.deepEqual(calls, [
          ['/admin/company/7'],
          ['/admin/companyExam/12'],
          ['/admin/examSection/42'],
          ['/admin/companyRole/9'],
        ]);
        await assert.rejects(() => adminCompanyService.deleteCompany('  '), /Company ID is required/);
        await assert.rejects(() => adminCompanyService.deleteCompanyExam(0), /Valid company exam ID/);
        await assert.rejects(() => adminCompanyService.deleteExamSection(-1), /Valid exam section ID/);
        await assert.rejects(() => adminCompanyService.deleteCompanyRole(Number.NaN), /Valid company role ID/);
      } finally {
        apiClient.delete = originalDelete;
      }
    });
  });

  describe('company catalog pagination', () => {
    it('loads and de-duplicates every backend page for global client filters', async () => {
      const requestedPages = [];
      const requestedPageSizes = [];
      apiClient.post = async (_url, payload) => {
        requestedPages.push(payload.pageNumber);
        requestedPageSizes.push(payload.pageSize);
        return {
          statusCode: 200,
          data: {
            content: payload.pageNumber === 0
              ? [{ id: 1, name: 'Alpha' }, { id: 2, name: 'Beta' }]
              : [{ id: 2, name: 'Beta' }, { id: 3, name: 'Gamma' }],
            pageNumber: payload.pageNumber,
            pageSize: 24,
            totalElements: 3,
            totalPages: 2,
          },
        };
      };

      const response = await companyService.getAllCompanies();
      assert.deepEqual(requestedPages, [0, 1]);
      assert.deepEqual(requestedPageSizes, [24, 24]);
      assert.deepEqual(response.data.map((company) => company.name), ['Alpha', 'Beta', 'Gamma']);
    });

    it('rejects malformed catalog responses instead of reporting an empty company list', async () => {
      apiClient.post = async () => ({ statusCode: 200, data: { unexpected: true } });
      await assert.rejects(
        () => companyService.getAllCompanies(),
        /Unexpected companies response format/
      );
    });
  });
});
