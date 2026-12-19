# Amihan Coffee House

This fictional café site includes a connected pickup-order demo. From the project folder, run:

```powershell
node server.cjs
```

Open [the café site](http://127.0.0.1:4173/) and [the staff dashboard](http://127.0.0.1:4173/dashboard.html) in separate tabs. Use sample details to place an order, then confirm it in the dashboard. Both pages refresh their order state automatically. Start both pages through the server to use the connected workflow.

The local server listens on the loopback address and stores demo orders in the Git-ignored `.local-orders.json` by default. Set `STAFF_PASSWORD` in the process environment to test the sign-in screen locally. Set `DATABASE_URL` and run `npm ci` to use PostgreSQL locally. Open `dashboard.html` directly from disk to use the offline demo with sample orders.

## Deploy the portfolio demo

1. Push the files to your GitHub repository.
2. In Render, choose **New → Blueprint** and connect that repository. The included `render.yaml` configures a free Node web service and a free PostgreSQL database.
3. When Render asks for `STAFF_PASSWORD`, enter a unique password of at least 16 characters. Enter it directly in Render and keep it out of the repository.
4. After deployment, open the Render URL. Submit a sample order and sign in at `/dashboard.html` on a second device to confirm it.

The hosted app requires PostgreSQL and staff sign-in. It creates the order table on startup. The online database starts empty. Local demo orders are kept on your PC. Staff sessions last two hours or until the server restarts. Email and online payments are outside this demo. Render's free service can sleep when idle and its free PostgreSQL database expires after 30 days.
