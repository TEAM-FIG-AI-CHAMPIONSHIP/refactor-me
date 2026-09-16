This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## GitHub repository evidence preview

Moved to [`docs/repository-evidence.md`](../../docs/repository-evidence.md) —
the dev preview, the selection rules, and the selection benchmark
(`npm run bench:evidence`) are documented there.

## Reverse match result card preview

`/match/{role}/result` leaves its three stages (fit/step/far) empty while
`reverseMatch()` returns `null`, so the company cards cannot be seen there. Open
[http://localhost:3000/dev/reverse-result](http://localhost:3000/dev/reverse-result)
to render them with mock verdicts. Company names, logos and publish status come
from the real `index.json`; only the verdict (which stage, and why) is made up.
The page returns `404` in production, so the mock verdicts never reach users.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
