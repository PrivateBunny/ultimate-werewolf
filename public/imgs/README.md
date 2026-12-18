# imgs

All images used in the game go in this folder.

Next.js serves everything in `public/` from the site root, so a file saved as
`public/imgs/night.png` is available in the code and CSS as `/imgs/night.png`:

    background: url('/imgs/night.png')
    <img src="/imgs/night.png" alt="" />

Use only letters, digits, `-` and `_` in file names (no spaces), for example
`phase-night.png`, `role-seer.png`.
