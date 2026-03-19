import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? "3000");
const app = createApp();

app.listen(port, () => {
  // Keep startup log short for dedicated watcher windows.
  console.log(`api listening on ${port}`);
});
