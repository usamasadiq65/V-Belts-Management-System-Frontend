# Deploy the V-Belts frontend on Modal

The frontend uses a same-origin server proxy for all API calls. The browser therefore keeps the HttpOnly authentication cookie on the frontend origin; it never needs the Neon URL or direct access to the backend host.

Create a Modal secret named `vbelts-frontend` containing `BACKEND_API_URL`, set to the deployed backend base URL including `/api` (for example, `https://<your-backend>.modal.run/api`). Then deploy from this directory:

```sh
modal deploy modal_app.py
```

The Modal image uses Node.js 22 and runs the Next.js standalone server. Do not add database credentials to this frontend secret.
