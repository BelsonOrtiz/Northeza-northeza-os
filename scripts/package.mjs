import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
mkdirSync('dist', { recursive: true });
execFileSync('tar', ['-czf', 'dist/northeza-os-0.1.0.tar.gz', '--exclude=node_modules', 'packages', 'apps', 'scripts', 'tests', 'docs', 'package.json', 'package-lock.json', 'tsconfig.json', 'README.md', 'Dockerfile', '.dockerignore', '.gitignore', '.github'], { stdio: 'inherit' });
