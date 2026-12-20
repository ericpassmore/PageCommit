const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function repoName(value) {
  const raw = value.trim().replace(/^https:\/\/github\.com\//i, '').replace(/\.git\/?$/, '').replace(/\/$/, '');
  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(raw)) throw new Error('Enter a GitHub repository as owner/name.');
  return raw;
}

export function base64Bytes(value) {
  const binary = atob(value.replace(/\s/g, ''));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

export function bytesBase64(bytes) {
  let binary = '';
  for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}

export class GitHub {
  #token;
  constructor(token, fetcher = (...args) => globalThis.fetch(...args)) {
    if (!token.trim()) throw new Error('Enter a GitHub personal access token.');
    this.#token = token.trim();
    this.fetcher = fetcher;
  }
  async request(path, method = 'GET', body) {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid GitHub API path.');
    const response = await this.fetcher(API + path, {
      method, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: {
        Authorization: 'Bearer ' + this.#token,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body === undefined ? {} : {'Content-Type':'application/json'})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new GitHubError(response.status, 'GitHub ' + response.status + ': ' + (result.message || response.statusText));
    return result;
  }
  async info(repo) { return this.request('/repos/' + repoName(repo)); }
  async branches(repo) {
    const names = [];
    for (let page=1;page<=20;page++) {
      const batch = await this.request('/repos/' + repoName(repo) + '/branches?per_page=100&page=' + page);
      names.push(...batch.map(x=>x.name));
      if (batch.length < 100) break;
    }
    return names;
  }
  async head(repo, branch) {
    const r = await this.request('/repos/' + repoName(repo) + '/git/ref/heads/' + branch.split('/').map(encodeURIComponent).join('/'));
    return r.object.sha;
  }
  async snapshot(repo, branch) {
    const base = '/repos/' + repoName(repo);
    const commit = await this.head(repo, branch);
    const c = await this.request(base + '/git/commits/' + commit);
    const tree = await this.request(base + '/git/trees/' + c.tree.sha + '?recursive=1');
    if (tree.truncated) throw new Error('Repository tree exceeds GitHub’s recursive listing limit. Choose a smaller repository.');
    return { commit, tree: c.tree.sha, files: new Map(tree.tree.filter(x=>x.type==='blob' && (x.mode === '100644' || x.mode === '100755')).map(x=>[x.path,x])) };
  }
  async blob(repo, sha) {
    const b = await this.request('/repos/' + repoName(repo) + '/git/blobs/' + sha);
    if (b.encoding !== 'base64') throw new Error('Unsupported blob encoding.');
    return base64Bytes(b.content);
  }
  async publish(repo, branch, snapshot, changes, message) {
    if (!message.trim() || !changes.size) throw new Error('Enter a commit message and make at least one change.');
    const base = '/repos/' + repoName(repo);
    if (await this.head(repo, branch) !== snapshot.commit) throw new Error('The branch has changed since you opened it. Export your changes, reconnect and reconcile them before publishing.');
    const entries = [];
    for (const [path, value] of changes) {
      if (!path || path.split('/').some(p=>!p || p==='.' || p==='..')) throw new Error('Invalid repository file path.');
      const mode = snapshot.files.get(path)?.mode || '100644';
      if (typeof value === 'string') entries.push({path, mode, type:'blob', content:value});
      else {
        const blob = await this.request(base+'/git/blobs','POST',{content:bytesBase64(value),encoding:'base64'});
        entries.push({path,mode,type:'blob',sha:blob.sha});
      }
    }
    const tree = await this.request(base+'/git/trees','POST',{base_tree:snapshot.tree,tree:entries});
    const commit = await this.request(base+'/git/commits','POST',{message:message.trim(),tree:tree.sha,parents:[snapshot.commit]});
    if (await this.head(repo, branch) !== snapshot.commit) throw new Error('The branch changed while preparing the commit. Nothing was published.');
    await this.request(base+'/git/refs/heads/'+branch.split('/').map(encodeURIComponent).join('/'),'PATCH',{sha:commit.sha,force:false});
    return commit.sha;
  }
}
