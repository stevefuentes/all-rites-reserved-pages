import chokidar from 'chokidar';
import { execFile } from 'node:child_process';

let running = false;
let pending = false;

function generate() {
  if (running) {
    pending = true;
    return;
  }

  running = true;

  execFile(
    'node',
    ['scripts/generate-content-config.mjs'],
    (error, stdout, stderr) => {
      if (error) {
        console.error(stderr || error.message);
      } else {
        process.stdout.write(stdout);
      }

      running = false;

      if (pending) {
        pending = false;
        generate();
      }
    }
  );
}

chokidar.watch('.pages.yml', {
  ignoreInitial: true,
}).on('change', () => {
  console.log('.pages.yml changed — regenerating Astro schema...');
  generate();
});

console.log('Watching .pages.yml for changes...');