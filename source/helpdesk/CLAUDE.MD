# Build and Test Commands
- Build: `npm run build`
- Dev server: `npm run dev`
- Run local server preview: `npm run preview`
- Test: `npm run test`
- Test file: `npm run test -- [filename]`
- Lint check: `npm run lint`

# Code Style Guidelines
- Use React functional components with arrow function declarations.
- Enforce explicit return types for custom hooks and helpers.
- State Management: Put Zustand stores under `src/store/` and React Context under `src/context/`.
- Styling: Use Tailwind CSS utility classes.
- TypeScript: Enforce strict typings. Never use `any` as a type.
- Formatting: 2 spaces indent, single quotes, no trailing semi-colons.

# Project Architecture & Directories
- Routing: Configured using React Router under `src/routes/` or `src/router.tsx`.
- Component folders: `src/components/ui/` for shared design elements (e.g., buttons, inputs), `src/components/layout/` for structural frames.
- Feature modules: Organize complex code under `src/features/[feature-name]/`.
- Assets directory: Store unprocessed images and svgs inside `public/`.
- Exclude paths: Do not scan or edit `dist/`, `node_modules/`, or dev cache directories.