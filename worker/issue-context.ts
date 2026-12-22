import { tracing } from 'cloudflare:workers';

type IssueAttribute = boolean | number | string;

export function attachIssueContext(
  attributes: Record<string, IssueAttribute | undefined>
): void {
  const span = tracing.getActiveSpan();
  if (!span) {
    return;
  }

  const defined: Record<string, IssueAttribute> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === '') {
      continue;
    }
    defined[key] = value;
  }

  if (Object.keys(defined).length > 0) {
    span.setAttributes(defined);
  }
}
