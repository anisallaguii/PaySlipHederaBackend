import { app } from "./app.js";
import { env } from "./config/env.js";

app.listen(env.PORT, () => {
  console.log(`PaySlip backend running on http://localhost:${env.PORT}`);
});
