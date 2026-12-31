import { parseSync, type Comment } from '@swc-next/parser';
import remarkMdx, { type Options } from 'remark-mdx';
import type { Plugin, Preset } from 'unified';

// micromark uses these offsets to locate errors in the document and to
// distinguish incomplete ESM blocks from errors that more input cannot fix.
function syntaxError(message: string, pos: number, raisedAt: number) {
  return Object.assign(new SyntaxError(message), { pos, raisedAt });
}

function parse(
  source: string,
  options: { onComment?: Comment[] },
  expression: boolean,
) {
  const offset = expression ? 1 : 0;
  const result = parseSync(expression ? `(${source})` : source, {
    sourceType: 'module',
    lang: 'jsx',
    errorRecovery: true,
    semanticErrors: true,
    preserveParens: true,
  });
  const error = result.diagnostics.find(item => item.severity === 'error');
  if (error) {
    const start = Math.max(0, error.start - offset);
    throw syntaxError(error.message, start, error.end - offset);
  }
  for (const comment of result.comments) {
    comment.start -= offset;
    comment.end -= offset;
    options.onComment?.push(comment);
  }
  return result.program;
}

// SWC Next accepts programs. A surrounding pair of parentheses gives us
// expression context (including object literals and JSX). Require the pair
// to wrap the entire input, then undo its UTF-16 offset before micromark
// maps nodes and comments back into the Markdown source.
function parseExpressionAt(
  source: string,
  start: number,
  options: { onComment?: Comment[] },
) {
  const { body } = parse(source, options, true);
  const statement = body[0];
  if (
    start !== 0 ||
    body.length !== 1 ||
    statement.type !== 'ExpressionStatement' ||
    statement.expression.type !== 'ParenthesizedExpression' ||
    statement.expression.end !== source.length + 2
  ) {
    throw syntaxError('Expected a single MDX expression', start, source.length);
  }
  const expression = statement.expression.expression;
  const pending: unknown[] = [expression];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== 'object') continue;
    if (
      'start' in value &&
      'end' in value &&
      typeof value.start === 'number' &&
      typeof value.end === 'number'
    ) {
      value.start--;
      value.end--;
    }
    pending.push(...Object.values(value));
  }
  return expression;
}

// unified merges this configuration with the remark-mdx registration in
// @mdx-js/mdx. The extension calls only these two methods and supplies an
// array for comments. Its types refer to Acorn's concrete AST classes.
const parser = {
  parse: (source: string, options: { onComment?: Comment[] }) =>
    parse(source, options, false),
  parseExpressionAt,
} as unknown as NonNullable<Options['acorn']>;

// micromark hardcodes the name of its default parser in syntax errors.
// Keep the original VFileMessage and position, but report the actual parser.
const reportSyntaxErrors: Plugin = function () {
  const parse = this.parser!;
  this.parser = (source, file) => {
    try {
      return parse(source, file);
    } catch (error) {
      if (
        error instanceof Error &&
        'ruleId' in error &&
        error.ruleId === 'acorn'
      ) {
        error.message = error.message.replace('with acorn', 'with SWC Next');
        if ('reason' in error) error.reason = error.message;
      }
      throw error;
    }
  };
};

export const swcMdx: Preset = {
  plugins: [[remarkMdx, { acorn: parser }], reportSyntaxErrors],
};
