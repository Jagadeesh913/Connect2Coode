import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Admin question UI contracts', () => {
  it('keeps dialog escape available when dynamic form options fail', () => {
    const source = fs.readFileSync(
      'src/features/admin/components/questions/QuestionFormModal.tsx',
      'utf8'
    );

    assert.match(
      source,
      /onClick=\{onClose\}[\s\S]*?disabled=\{submitting\}/,
      'Cancel must not be disabled by reference-library loading or failure'
    );
    assert.match(
      source,
      /onClick=\{handleSubmit\(handleFormSubmit, handleInvalidSubmit\)\}[\s\S]*?disabled=\{submitting \|\| referenceLoading \|\| Boolean\(referenceError\)\}/,
      'Save must remain disabled until required dynamic options are authoritative'
    );
    assert.match(source, /setActiveTab\('METADATA'\);\s*const firstError = Object\.values\(validationErrors\)/);
  });

  it('surfaces retryable dynamic filter failures instead of silently showing empty filters', () => {
    const source = fs.readFileSync('src/features/admin/pages/AdminQuestions.tsx', 'utf8');

    assert.match(source, /error=\{filterOptionsError\}/);
    assert.match(source, /onRetry=\{retryFilterOptions\}/);
    assert.match(source, /aria-label="Filter questions by difficulty"/);
    assert.match(source, /aria-label="Filter questions by topic"/);
    assert.match(source, /aria-label="Filter questions by company"/);
  });

  it('transitions a successful create to its saved identity before attaching test cases', () => {
    const source = fs.readFileSync('src/features/admin/pages/AdminQuestions.tsx', 'utf8');
    const saveIndex = source.indexOf('const savedQuestion = res.data;');
    const identityIndex = source.indexOf('setSelectedQuestion({', saveIndex);
    const invalidateIndex = source.indexOf('dispatch(invalidateProblemCache())', saveIndex);
    const testCaseIndex = source.indexOf('await adminQuestionService.addTestCases', saveIndex);

    assert.ok(saveIndex > -1, 'the question save response must be captured');
    assert.ok(identityIndex > saveIndex && identityIndex < testCaseIndex, 'the form must receive the saved ID before test-case attachment');
    assert.ok(invalidateIndex > saveIndex && invalidateIndex < testCaseIndex, 'the primary save must invalidate problem caches even when test cases fail');
    assert.match(source.slice(identityIndex, testCaseIndex), /id: targetQuestionId/);
  });

  it('resets pagination immediately when the question search changes', () => {
    const source = fs.readFileSync('src/features/admin/pages/AdminQuestions.tsx', 'utf8');
    assert.match(
      source,
      /onChange=\{\(e\) => \{\s*setSearchTerm\(e\.target\.value\);\s*setPageNumber\(0\);\s*\}\}/
    );
  });

  it('allows removing any company association during question edit', () => {
    const source = fs.readFileSync(
      'src/features/admin/components/questions/QuestionFormModal.tsx',
      'utf8'
    );
    assert.doesNotMatch(source, />\s*API-linked\s*<\/span>/);
    assert.doesNotMatch(source, /Existing associations cannot be removed by the current API/);
    assert.match(source, /handleRemoveCompany\(c\)/);
    assert.match(source, /setSelectedCompanies\(\(current\) => current\.filter/);
    const saveSource = fs.readFileSync('src/features/admin/pages/AdminQuestions.tsx', 'utf8');
    assert.doesNotMatch(saveSource, /Removing a company is not supported/);
    assert.match(saveSource, /const companiesChanged = removesExistingAssociation \|\| addsNewAssociation;/);
    assert.match(saveSource, /companiesToSubmit = companiesChanged\s*\? resolvedCompanies\.filter/);
  });

  it('isolates runtime code drafts by question and language', () => {
    const source = fs.readFileSync(
      'src/features/admin/components/questions/AdminCodeTestModal.tsx',
      'utf8'
    );
    assert.match(source, /useRef<Record<string, string>>\(\{\}\)/);
    assert.match(source, /const draftKey = `\$\{question\.id\}_\$\{nextLanguageId\}`/);
    assert.match(source, /const activeDraftKey = question\?\.id && selectedLanguageId !== null/);
    assert.match(source, /codeDraftsRef\.current = \{ \.\.\.codeDraftsRef\.current, \[activeDraftKey\]: nextCode \}/);
  });

  it('sends the live question limits and renders admin execution metrics', () => {
    const formSource = fs.readFileSync(
      'src/features/admin/components/questions/QuestionFormModal.tsx',
      'utf8'
    );
    const pageSource = fs.readFileSync('src/features/admin/pages/AdminQuestions.tsx', 'utf8');
    const runnerSource = fs.readFileSync(
      'src/features/admin/components/questions/AdminCodeTestModal.tsx',
      'utf8'
    );
    const dashboardRunnerSource = fs.readFileSync(
      'src/features/admin/components/dashboard/DashboardCodeRunner.tsx',
      'utf8'
    );

    assert.match(formSource, /register\('timeLimit'\)/);
    assert.match(formSource, /register\('memoryLimit'\)/);
    assert.match(pageSource, /timeLimit: resolvedTimeLimit/);
    assert.match(pageSource, /memoryLimit: resolvedMemoryLimit/);
    assert.match(pageSource, /timeLimitSeconds: resolvedTimeLimit \?\? null/);
    assert.match(pageSource, /memoryLimitMb: resolvedMemoryLimit \?\? null/);
    assert.match(runnerSource, /Time: \{result\.executionTime\}/);
    assert.match(runnerSource, /Memory: \{result\.memoryUsage\}/);
    assert.match(runnerSource, /Time: <strong>\{tc\.executionTime\}<\/strong>/);
    assert.match(runnerSource, /Memory: <strong>\{tc\.memoryUsage\}<\/strong>/);
    assert.match(dashboardRunnerSource, /Time: <strong>\{tc\.executionTime\}<\/strong>/);
    assert.match(dashboardRunnerSource, /Memory: <strong>\{tc\.memoryUsage\}<\/strong>/);
  });

  it('clears detail cache on invalidation and displays limits and formats to users', () => {
    const sliceSource = fs.readFileSync('src/features/problems/redux/problemSlice.ts', 'utf8');
    const mapperSource = fs.readFileSync('src/core/mappers/problemMapper.ts', 'utf8');
    const detailSource = fs.readFileSync('src/features/problems/pages/ProblemDetails.tsx', 'utf8');

    assert.match(sliceSource, /state\.detailCache = \{\};/);
    assert.match(sliceSource, /state\.selectedProblem = null;/);
    assert.match(mapperSource, /isActive:/);
    assert.match(mapperSource, /timeLimitSeconds:/);
    assert.match(mapperSource, /memoryLimitMb:/);
    assert.match(detailSource, /problem\.timeLimitSeconds \?\? problem\.timeLimit/);
    assert.match(detailSource, /problem\.memoryLimitMb \?\? problem\.memoryLimit/);
    assert.match(detailSource, /problem\.inputFormat/);
    assert.match(detailSource, /problem\.outputFormat/);
  });

  it('asks native vs external at the top and hides native-only fields for external problems', () => {
    const formSource = fs.readFileSync(
      'src/features/admin/components/questions/QuestionFormModal.tsx',
      'utf8'
    );
    const nativeSelectorIndex = formSource.indexOf('Is this a Connect 2 Code Native Problem?');
    const titleIndex = formSource.indexOf('id="question-title"');
    const descriptionIndex = formSource.indexOf('id="question-description"');
    const testCasesTabIndex = formSource.indexOf('2. Test Cases');

    assert.ok(nativeSelectorIndex > -1, 'native vs external selector must exist');
    assert.ok(nativeSelectorIndex < titleIndex, 'native vs external selector must appear before title');
    assert.ok(descriptionIndex > nativeSelectorIndex, 'description must appear after selector');
    assert.ok(testCasesTabIndex > -1, 'test cases tab must remain available for native problems');
    assert.match(formSource, /\{isOwnProblem \? \(/);
    assert.match(formSource, /\{!isOwnProblem && \(/);
    assert.match(formSource, /clearErrors\(\['leetCodeUrl', 'gfgUrl', 'hackerRankUrl'\]\)/);
    assert.match(formSource, /clearErrors\(\['description', 'timeLimit', 'memoryLimit'\]\)/);
    assert.match(formSource, /\{isOwnProblem && activeTab === 'TESTCASES' && \(/);
    assert.match(formSource, /description: isOwn\s*\?\s*\(data\.description \|\| ''\)\.trim\(\)/);
    assert.match(formSource, /register\('inputFormat'\)/);
    assert.match(formSource, /register\('outputFormat'\)/);
    assert.match(formSource, /initialData\.timeLimitSeconds/);
    assert.match(formSource, /initialData\.memoryLimitMb/);
  });

  it('renders available external platform links instead of Solve for external problems', () => {
    const tableSource = fs.readFileSync(
      'src/features/problems/components/CodingQuestionTable.tsx',
      'utf8'
    );
    const roadmapSource = fs.readFileSync(
      'src/features/roadmaps/pages/RoadmapDetails.tsx',
      'utf8'
    );
    const detailSource = fs.readFileSync(
      'src/features/problems/pages/ProblemDetails.tsx',
      'utf8'
    );

    assert.match(tableSource, /getExternalProblemLinks\(question\)/);
    assert.match(roadmapSource, /getExternalProblemLinks\(p\)/);
    assert.doesNotMatch(roadmapSource, /Temporarily Commented Out/);
    assert.match(detailSource, /isExternalProblem\(problem\)/);
  });

  it('offers a No Select option for platform and sends null qpf fields when cleared', () => {
    const formSource = fs.readFileSync('src/features/admin/components/questions/QuestionFormModal.tsx', 'utf8');
    const schemaSource = fs.readFileSync('src/core/validation/schemas/adminSchemas.ts', 'utf8');
    const adminQuestionsSource = fs.readFileSync('src/features/admin/pages/AdminQuestions.tsx', 'utf8');

    assert.match(formSource, /\{\s*value:\s*'',\s*label:\s*'No Select'\s*\}/);
    assert.match(formSource, /setValue\('qpfRefGroupCode',\s*null/);
    assert.match(formSource, /!initialData\s*&&\s*codeField\s*!==\s*'qpfRefCode'/);
    assert.match(schemaSource, /qpfRefCode:\s*z\.string\(\)\.nullable\(\)\.optional\(\)/);
    assert.match(schemaSource, /qpfRefName:\s*z\.string\(\)\.nullable\(\)\.optional\(\)/);
    assert.match(schemaSource, /qpfRefGroupCode:\s*z\.string\(\)\.nullable\(\)\.optional\(\)/);
    assert.match(adminQuestionsSource, /qpfRefGroupCode:\s*hasPlatform\s*\?/);
    assert.match(adminQuestionsSource, /qpfRefCode:\s*hasPlatform\s*\?\s*normalizedQpfCode\s*:\s*null/);
    assert.match(adminQuestionsSource, /qpfRefName:\s*hasPlatform\s*\?/);
  });

  it('offers a No Select option for topic and sends null topic fields when cleared', () => {
    const formSource = fs.readFileSync('src/features/admin/components/questions/QuestionFormModal.tsx', 'utf8');
    const schemaSource = fs.readFileSync('src/core/validation/schemas/adminSchemas.ts', 'utf8');
    const adminQuestionsSource = fs.readFileSync('src/features/admin/pages/AdminQuestions.tsx', 'utf8');

    assert.match(formSource, /id="question-topic"[\s\S]*?\{\s*value:\s*'',\s*label:\s*'No Select'\s*\}/);
    assert.match(formSource, /setValue\('topicRefGroupCode',\s*null/);
    assert.match(formSource, /codeField\s*!==\s*'topicRefCode'/);
    assert.match(schemaSource, /topicRefCode:\s*z\.string\(\)\.nullable\(\)\.optional\(\)/);
    assert.match(schemaSource, /topicRefName:\s*z\.string\(\)\.nullable\(\)\.optional\(\)/);
    assert.match(schemaSource, /topicRefGroupCode:\s*z\.string\(\)\.nullable\(\)\.optional\(\)/);
    assert.match(adminQuestionsSource, /topicRefGroupCode:\s*hasTopic\s*\?/);
    assert.match(adminQuestionsSource, /topicRefCode:\s*hasTopic\s*\?\s*normalizedTopicCode\s*:\s*null/);
    assert.match(adminQuestionsSource, /topicRefName:\s*hasTopic\s*\?/);
  });
});
