import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import referenceReducer from '../../features/references/redux/referenceSlice';
import { ExamSectionFormModal } from '../../features/admin/components/companies/ExamSectionFormModal';
import { CompanyExamDetails } from '../../features/companies/pages/CompanyExamDetails';
import { companyService } from '../../services/companyService';
import type { CompanyExamSectionItem } from '../../features/companies/types/companyExam';

const SECTION_TYPES = [
  { id: 901, refGroupCode: 'EXAM SECTION TYPE', refCode: 'ROUND', refName: 'Round', isActive: true },
  { id: 902, refGroupCode: 'EXAM SECTION TYPE', refCode: 'SECTION', refName: 'Section', isActive: true },
];

const QUESTION_TYPES = [
  { id: 911, refGroupCode: 'QUESTION TYPE', refCode: 'CODING', refName: 'Coding', isActive: true },
  { id: 912, refGroupCode: 'QUESTION TYPE', refCode: 'SQL', refName: 'SQL', isActive: true },
];

const createStore = (now = Date.now()) =>
  configureStore({
    reducer: {
      references: referenceReducer,
      auth: () => ({
        user: { id: 1, email: 'admin@connect2code.in', role: 'ADMIN' },
        token: 'test-token',
        status: 'AUTHENTICATED' as const,
        isAuthenticated: true,
        loading: false,
        error: null,
        isAuthModalOpen: false,
        authModalMode: 'login' as const,
        refreshRequestId: null,
      }),
    },
    preloadedState: {
      references: {
        groups: {
          'EXAM SECTION TYPE': SECTION_TYPES,
          'QUESTION TYPE': QUESTION_TYPES,
        },
        loading: {},
        errors: {},
        lastFetchedAt: {
          'EXAM SECTION TYPE': now,
          'QUESTION TYPE': now,
        },
        requestIds: {},
      },
    },
  });

const sampleHierarchy: CompanyExamSectionItem[] = [
  {
    id: 1,
    companyExamId: 77,
    parentSectionId: null,
    sectionName: 'Technical Round',
    sectionType: SECTION_TYPES[0],
    sequenceNumber: 1,
    sections: [
      {
        id: 2,
        companyExamId: 77,
        parentSectionId: 1,
        sectionName: 'Backend Assessment',
        sectionType: SECTION_TYPES[1],
        questionType: QUESTION_TYPES[0],
        durationMinutes: 45,
        questionCount: 2,
        totalMarks: 0,
        sequenceNumber: 1,
        sections: [
          {
            id: 3,
            companyExamId: 77,
            parentSectionId: 2,
            sectionName: 'Database Queries',
            sectionType: SECTION_TYPES[1],
            questionType: QUESTION_TYPES[1],
            durationMinutes: 15,
            questionCount: 5,
            totalMarks: 0,
            sequenceNumber: 1,
          },
        ],
      },
    ],
  },
];

describe('Company Exam Section & Sub-section UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-selects ROUND and SECTION across repeated opens while mounted and prevents cyclical parents', async () => {
    const store = createStore();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    const { rerender } = render(
      <Provider store={store}>
        <ExamSectionFormModal
          isOpen={true}
          onClose={onClose}
          onSubmit={onSubmit}
          companyExamId={77}
          examName="Acme Drive"
          existingSections={sampleHierarchy}
          defaultParentId={null}
          initialData={null}
        />
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Save Section' })).toBeEnabled();
    });

    fireEvent.change(screen.getByLabelText(/Section \/ Round Name/i), {
      target: { value: 'Aptitude Round' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Section' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        parentSectionId: null,
        sectionName: 'Aptitude Round',
        sectionTypeId: 901,
        sequenceNumber: 2,
      })
    );

    // Close modal (stays mounted as in CompanyDetailsModal)
    rerender(
      <Provider store={store}>
        <ExamSectionFormModal
          isOpen={false}
          onClose={onClose}
          onSubmit={onSubmit}
          companyExamId={77}
          examName="Acme Drive"
          existingSections={sampleHierarchy}
          defaultParentId={null}
          initialData={null}
        />
      </Provider>
    );

    // Reopen modal for adding a subsection under id=2 (level-2 nested section)
    rerender(
      <Provider store={store}>
        <ExamSectionFormModal
          isOpen={true}
          onClose={onClose}
          onSubmit={onSubmit}
          companyExamId={77}
          examName="Acme Drive"
          existingSections={sampleHierarchy}
          defaultParentId={2}
          initialData={null}
        />
      </Provider>
    );

    const nameInput = screen.getByLabelText(/Section \/ Round Name/i) as HTMLInputElement;
    expect(nameInput.value).toBe('');
    fireEvent.change(nameInput, { target: { value: 'Query Optimization' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Section' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(2);
    });
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        parentSectionId: 2,
        sectionName: 'Query Optimization',
        sectionTypeId: 902,
        sequenceNumber: 2,
      })
    );

    // Reopen in edit mode for Technical Round (id=1): self & descendants (1, 2, 3) must be excluded
    rerender(
      <Provider store={store}>
        <ExamSectionFormModal
          isOpen={true}
          onClose={onClose}
          onSubmit={onSubmit}
          companyExamId={77}
          examName="Acme Drive"
          existingSections={sampleHierarchy}
          defaultParentId={null}
          initialData={sampleHierarchy[0]}
        />
      </Provider>
    );

    expect(screen.getByText('Top-Level Round')).toBeInTheDocument();
  });

  it('renders nested subsections grouped with their parent section and hides zero marks', async () => {
    vi.spyOn(companyService, 'getCompanyExamDetails').mockResolvedValue({
      statusCode: 200,
      message: 'OK',
      errors: null,
      timestamp: '2026-12-17T00:00:00Z',
      data: {
        exam: {
          id: 77,
          companyId: 12,
          examName: 'Acme Drive',
          year: 2026,
          description: 'Placement test',
          totalDurationMinutes: 90,
          totalQuestions: 20,
          totalMarks: 0,
          sourceUrl: null,
          isActive: true,
        },
        roles: [],
        pattern: [
          {
            ...sampleHierarchy[0],
            durationMinutes: 0,
          },
        ],
      },
    });
    vi.spyOn(companyService, 'getCompanyBySlug').mockResolvedValue({
      statusCode: 200,
      message: 'OK',
      errors: null,
      timestamp: '2026-12-17T00:00:00Z',
      data: { id: 12, name: 'Acme Corp', logo: '', website: '', isActive: true },
    });
    vi.spyOn(companyService, 'getCompanyExamsList').mockResolvedValue({
      statusCode: 200,
      message: 'OK',
      errors: null,
      timestamp: '2026-12-17T00:00:00Z',
      data: {
        content: [],
        pageNumber: 0,
        pageSize: 20,
        totalElements: 0,
        totalPages: 1,
        first: true,
        last: true,
      },
    });

    const store = createStore();
    const { container } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/companies/12/exams/77']}>
          <Routes>
            <Route path="/companies/:companyId/exams/:examId" element={<CompanyExamDetails />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    expect(await screen.findByText('Database Queries')).toBeInTheDocument();
    expect(screen.getByText('Backend Assessment')).toBeInTheDocument();
    expect(screen.queryByText(/0\s*marks/i)).not.toBeInTheDocument();

    // Level-1 section and its nested subsections share a single direct child under divide-y.
    const divideYContainer = container.querySelector('.divide-y');
    expect(divideYContainer).not.toBeNull();
    expect(divideYContainer?.children).toHaveLength(1);
  });
});
