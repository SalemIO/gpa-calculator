'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const math = require('./gpa.js');
const parser = require('./course-parser.js');
const terms = require('./terms.js');

function calculate(courses, options = {}) {
  return math.calculate({
    courses, priorGpa: '', priorHours: '', scale: math.standard, ...options
  });
}

test('Semester and cumulative GPAs weight each grade by its credit hours', () => {
  const courses = [{ credits: '4', grade: 'A' }, { credits: '2', grade: 'B+' }];
  const result = calculate(courses, { priorGpa: '3.125', priorHours: '16' });
  assert.equal(result.points, 22.66);
  assert.equal(result.semester, 22.66 / 6);
  assert.equal(result.oldPoints, 50);
  assert.equal(result.totalHours, 22);
  assert.equal(result.cumulative, 72.66 / 22);
  assert.equal(calculate(courses, { scale: math.tenths }).points, 22.6);
  assert.equal(calculate(courses, { priorGpa: '3' }).priorError, 'needHours');
});

test('Failed courses count while withdrawals, pass grades and zero hours do not', () => {
  const result = calculate([
    { credits: '3', grade: 'B' },
    { credits: '1', grade: 'F' },
    { credits: '0', grade: 'A' },
    ...['W', 'P', 'I', 'EX'].map(grade => ({ credits: '2', grade }))
  ]);
  assert.equal(result.excluded, 5);
  assert.equal(result.count, 2);
  assert.equal(result.hours, 4);
  assert.equal(result.semester, 2.25);
});

test('Invalid credits and missing grades remain editable without producing a GPA', () => {
  const result = calculate([
    { credits: '2', grade: '' },
    { credits: '-1', grade: 'B' },
    { credits: '', grade: 'A' }
  ]);
  assert.deepEqual(result.rows.map(row => row.reason), ['grade', 'invalid', 'credits']);
  assert.equal(result.pending, 3);
  assert.equal(result.hours, 0);
  assert.equal(result.semester, null);
  assert.equal(result.cumulative, null);
});

test('Plain-text course lists retain duplicate rows for review and skip summary lines', () => {
  const rows = parser.parse([
    'Course\tTitle\tCredits\tGrade',
    'ART 210\tCeramics\t3\tB+',
    'ART 210\tCeramics\t3\tB+',
    'MUS 230\tComposition\t2',
    'Overall GPA 3.200'
  ].join('\n'));
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { name: 'ART 210 Ceramics', credits: '3', grade: 'B+' });
  assert.deepEqual(rows[0], rows[1]);
  assert.equal(rows[2].grade, '');
});

test('All semesters retain term labels and repeated attempts through a JSON round trip', () => {
  const table = [
    'Overall GPA 3.450',
    'Subject\tTitle\tFinal Grade\tAttempted Hours\tEarned Hours\tGPA Hours\tQuality Points\tCRN\tTerm',
    'ART 210, S1\tCeramics\tC\t3.000\t3.000\t3.000\t6.00\t81001\tFall 2023',
    'MUS 230, S2\tComposition\t\t2.000\t\t\t\t81002\tFall 2024',
    'ART 210, S3\tCeramics\tA\t3.000\t3.000\t3.000\t12.00\t81003\tSpring 2024',
    'ART 210, S4\tCeramics\t\t0.000\t\t\t\t81004\tSpring 2024',
    'HIS 111, S1\tWorld History\tB\t1.000\t1.000\t1.000\t3.00\t81005\tFall 2023'
  ].join('\n');
  const parsed = terms.readText(table);
  assert.deepEqual(parsed.terms, ['Fall 2024', 'Spring 2024', 'Fall 2023']);
  assert.equal(parsed.overall, '3.450');
  assert.equal(parsed.skipped.length, 1);
  assert.equal(parsed.skipped[0].credits, '0');

  const courses = JSON.parse(JSON.stringify(parsed.rows));
  assert.equal(courses.length, 4);
  const attempts = courses.filter(row => row.name === 'ART 210 Ceramics');
  assert.deepEqual(attempts.map(row => [row.term, row.grade]), [
    ['Fall 2023', 'C'], ['Spring 2024', 'A']
  ]);
  const byTerm = parsed.terms.map(term => calculate(courses.filter(c => c.term === term)));
  assert.deepEqual(byTerm.map(r => r.semester), [null, 4, 2.25]);
  const combined = calculate(courses);
  assert.equal(combined.pending, 1);
  assert.equal(combined.hours, 7);
  assert.equal(combined.points, 21);
  assert.equal(combined.semester, 3);
  assert.equal(combined.cumulative, null);
});
