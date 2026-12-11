import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
  // Where pictures are sent is read from the environment (see src/media.ts). Say only whether it was found.
  const env = loadEnv(mode, ".", "VITE_")
  console.log(`Daybreak CMS: picture upload is ${env.VITE_MEDIA_WEBHOOK_URL ? "on" : "off"} in this build.`)
  return {
    plugins: [react()],
    server: {
      host: "127.0.0.1",
    },
  }
})
