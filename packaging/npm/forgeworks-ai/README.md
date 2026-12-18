# Forgeworks AI

A local-first AI agent for your terminal. It runs local models through llama.cpp (or a cloud provider you choose) and works with your files, shell and browser.

```sh
npm install -g forgeworks-ai
fai
```

`npx forgeworks-ai` runs it without installing.

The package installs the `fai` command (and `forgeworks-ai`, the same program). npm fetches one platform package with the prebuilt binary for your machine: macOS on Apple silicon, Linux x64 and arm64 (glibc 2.34 or newer), Windows x64.

Update with `npm install -g forgeworks-ai@latest`. `fai update` tells you the same, since npm owns this copy.

Other ways to install (the one-line installer, Homebrew, apt, dnf, the AUR, the desktop app): https://forgeworks.ai

License: MIT. Source: https://github.com/szentigrad3/forgeworks-ai
