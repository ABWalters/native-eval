// The made-up PRs of spec/fixtures/inbox.json, shared with the other apps.
import inbox from '../../../spec/fixtures/inbox.json';

export type FileInfo = {
  path: string;
  folder: string;
  name: string;
  additions: number;
  deletions: number;
  patch: string | null;
};

export type Note = {
  id: string;
  path: string;
  side: 'additions' | 'deletions';
  start: number;
  end: number;
  kind: 'change' | 'ask';
  quoted: string;
  body: string;
};

export type PullRequest = {
  repo: string;
  number: number;
  title: string;
  author: string;
  age: string;
  headSha: string;
  headRef: string;
  baseRef: string;
  artifacts: number;
  files: FileInfo[];
  notes: Note[];
};

function fileInfo(f: (typeof inbox.pulls)[number]['files'][number]): FileInfo {
  const slash = f.path.lastIndexOf('/');
  return {
    ...f,
    folder: slash === -1 ? '' : f.path.slice(0, slash),
    name: f.path.slice(slash + 1),
  };
}

export const pulls: PullRequest[] = inbox.pulls.map((p) => ({
  ...p,
  files: p.files.map(fileInfo),
  notes: p.notes as Note[],
}));

export function findPull(number: number): PullRequest | undefined {
  return pulls.find((p) => p.number === number);
}
