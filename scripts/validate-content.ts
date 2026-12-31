import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { allocateByRemainder } from '../src/domain/question-selection';
import { identifyContentFile, parseContentFiles } from '../src/services/content/catalog';
import type { ContentIssue } from '../src/services/content/catalog';
import type { ContentCatalog } from '../src/types/content';

export async function readContentDirectory(root = resolve('content')) {
  const entries: Record<string, unknown> = {};
  const issues: ContentIssue[] = [];
  async function walk(directory: string, relative: string) {
    const files = await readdir(directory, { withFileTypes: true });
    for (const file of files) {
      const path = relative + '/' + file.name;
      const absolute = resolve(directory, file.name);
      if (file.isDirectory()) await walk(absolute, path);
      else if (file.isFile() && identifyContentFile(path)) {
        try {
          entries[path] = JSON.parse(await readFile(absolute, 'utf8'));
        } catch (error) {
          issues.push({ severity: 'error', file: path, message: String(error) });
        }
      }
    }
  }
  await walk(root, 'content');
  return { entries, issues };
}

export function normalizeQuestion(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');
}

function grams(text: string, size = 3) {
  const letters = Array.from(text);
  if (letters.length < size) return new Set([text]);
  return new Set(
    Array.from({ length: letters.length - size + 1 }, (_, index) =>
      letters.slice(index, index + size).join(''),
    ),
  );
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>) {
  let shared = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const gram of smaller) if (larger.has(gram)) shared++;
  return shared / (a.size + b.size - shared || 1);
}

// Explicit references may occur anywhere. Bare letters need a clause boundary and
// a Japanese particle or list separator so labels such as アカウント A and M&A pass.
const explicitChoice =
  /(?:選択肢(?:の)?|(?:不?正解|正答|誤答|答え)\s*(?:の選択肢|[はが:]\s*[,、]?)|\b(?:options?|choices?)\s+|\b(?:correct |incorrect )?answers?\s*(?:is\s+|:\s*))[\s:「『([【`]*[A-Z](?![\w/&+-]|\.\w)/i;
const bareChoice =
  /(?:^|[。!?、,;:\n]|一方|または|ただし)[\s「『([【`]*[A-Z][\s」』)\]】`]*(?:は|が|を|では|には|(?:および|及び|または|と|・|、|,)[\s「『([【`]*[A-Z](?![\w/&+-]|\.\w))/u;

export function hasOptionLetterReference(explanation: string) {
  const normalized = explanation.normalize('NFKC');
  return explicitChoice.test(normalized) || bareChoice.test(normalized);
}

export function inspectExplanationReferences(catalog: ContentCatalog) {
  const issues: ContentIssue[] = [];
  const inspect = (id: string, field: string, explanation: string) => {
    if (hasOptionLetterReference(explanation)) {
      issues.push({
        severity: 'error',
        file: id,
        message: `${field}: Hard-coded option letter in explanation; refer to the option by its content`,
      });
    }
  };
  for (const question of catalog.questions) {
    inspect(question.id, 'explanation', question.explanation);
    for (const [option, explanation] of Object.entries(question.optionExplanations)) {
      inspect(question.id, `optionExplanations.${option}`, explanation);
    }
  }
  for (const lesson of catalog.lessons) {
    for (const question of lesson.checkQuestions) {
      inspect(lesson.id, `checkQuestions.${question.id}.explanation`, question.explanation);
    }
  }
  return issues;
}

export function inspectCoverage(catalog: ContentCatalog) {
  const issues: ContentIssue[] = [];
  const questionTexts = catalog.questions
    .filter((question) => question.reviewStatus !== 'archived')
    .map((question) => {
      const text = normalizeQuestion((question.scenario ?? '') + ' ' + question.question);
      return { id: question.id, text, grams: grams(text) };
    });
  for (const [index, a] of questionTexts.entries()) {
    for (let second = index + 1; second < questionTexts.length; second++) {
      const b = questionTexts[second]!;
      if (a.text && a.text === b.text) {
        issues.push({
          severity: 'error',
          file: a.id,
          message: `Exact duplicate question text with ${b.id}`,
        });
      } else if (
        a.grams.size >= 5 &&
        b.grams.size >= 5 &&
        Math.min(a.grams.size, b.grams.size) / Math.max(a.grams.size, b.grams.size) >= 0.72
      ) {
        const similarity = jaccard(a.grams, b.grams);
        if (similarity >= 0.72) {
          issues.push({
            severity: 'warning',
            file: a.id,
            message: `Similar question ${b.id} (trigram Jaccard ${similarity.toFixed(2)})`,
          });
        }
      }
    }
  }
  for (const exam of catalog.exams) {
    const questions = catalog.questions.filter(
      (question) => question.examId === exam.id && question.reviewStatus === 'verified',
    );
    if (questions.length < exam.questionCount) {
      issues.push({
        severity: 'warning',
        file: exam.id,
        message: `Verified coverage ${questions.length}/${exam.questionCount} for a full mock`,
      });
    }
    if (questions.length < 10) continue;
    const quotas = allocateByRemainder(questions.length, exam.domains);
    for (const domain of exam.domains) {
      const actual = questions.filter((question) => question.domain === domain.id).length;
      const target = quotas.get(domain.id)!;
      if (actual === 0 || Math.abs(actual - target) / questions.length > 0.1) {
        issues.push({
          severity: 'warning',
          file: exam.id,
          message: `Domain ${domain.id} has ${actual} verified questions; proportional target ${target}`,
        });
      }
    }
    for (const difficulty of ['beginner', 'standard', 'applied', 'practical'] as const) {
      const actual = questions.filter((question) => question.difficulty === difficulty).length;
      if (actual === 0 || actual / questions.length > 0.7) {
        issues.push({
          severity: 'warning',
          file: exam.id,
          message: `Difficulty imbalance: ${difficulty} ${actual}/${questions.length}`,
        });
      }
    }
    if (new Set(questions.map((question) => question.type)).size < 2) {
      issues.push({
        severity: 'warning',
        file: exam.id,
        message: 'Verified pool contains only one selection format',
      });
    }
  }
  return issues;
}

export async function validateContent(root?: string) {
  const disk = await readContentDirectory(root);
  const { catalog, issues } = parseContentFiles(disk.entries);
  const missing = ['clf-c02', 'saa-c03'].flatMap((id): ContentIssue[] =>
    catalog.exams.some((exam) => exam.id === id)
      ? []
      : [{ severity: 'error', file: id, message: 'Missing exam configuration' }],
  );
  return {
    catalog,
    issues: [
      ...disk.issues,
      ...issues,
      ...missing,
      ...inspectExplanationReferences(catalog),
      ...inspectCoverage(catalog),
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { catalog, issues } = await validateContent();
    for (const issue of issues) console.error(`${issue.severity}: ${issue.file}: ${issue.message}`);
    const errors = issues.filter(({ severity }) => severity === 'error').length;
    console.log(
      `Content validation: ${catalog.exams.length} qualifications, ${catalog.questions.length} questions, ${errors} errors, ${issues.length - errors} warnings`,
    );
    if (errors) process.exitCode = 1;
  } catch (error) {
    console.error(String(error));
    process.exitCode = 1;
  }
}
