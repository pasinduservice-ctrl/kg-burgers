# Security and production checklist

- The Supabase URL and publishable key are client configuration, not secret credentials. RLS is essential.
- Never expose database password, service_role key, secret key, or personal driver/customer exports in GitHub.
- The SQL uses admin/driver role checks and RPCs for duty start/end and driver delivery status changes. Validate the policies in a test project before real customer data.
- This pack does not include a completed map UI, push notifications, speed-alert processing pipeline, reporting screens, driver invitation workflow, or production background location service. Those require implementation and end-to-end tests.
- Do not describe this as a finished, app-store-ready tracking product until background tracking, access controls, offline retries, retention schedule, and platform builds have been verified.
