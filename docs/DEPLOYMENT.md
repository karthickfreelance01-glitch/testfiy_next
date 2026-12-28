# Deploying TESTIFY to meritmax.co.in

**For `test.meritmax.co.in`** (a subdomain of `meritmax.co.in`): the code is in `testify-app` beside `public_html`. As root, run
`bash /home/meritmax/domains/test.meritmax.co.in/testify-app/scripts/server-setup.sh`.
The steps below do the same by hand, for reference.

The result is TESTIFY at `https://testify.meritmax.co.in`, running beside the existing
website, which is not touched.

These steps have not been run on your server. Do them one at a time, and stop if a
command reports an error. Do them on a day with no examination.

You need:

- **root SSH access** to the server (the `meritmax` panel login is not enough)
- an **admin** login to DirectAdmin, or root, for step 8
- your Razorpay keys and an email mailbox for sending mail

Commands marked **PowerShell** run on your PC. Everything else runs on the server as root.

---

## 1. Pack and upload the project (PowerShell)

```powershell
cd D:\testify
tar -czf D:\testify.tar.gz --exclude=node_modules --exclude=.next --exclude=.git --exclude=.env --exclude=.env.local --exclude=storage .
scp D:\testify.tar.gz root@meritmax.co.in:/tmp/
```

The archive deliberately leaves out your local `.env` and uploaded files.

## 2. Check the server

```bash
ssh root@meritmax.co.in
cat /etc/os-release
ss -ltnp | grep ':3000' || echo "port 3000 is free"
```

`ID_LIKE` containing `rhel` means AlmaLinux, Rocky or similar. Otherwise use the
Debian / Ubuntu commands. If port 3000 is taken, use another one in steps 7 and 8.

## 3. Install Node.js and PostgreSQL

**AlmaLinux / Rocky**

```bash
curl -fsSL https://rpm.nodesource.com/setup_24.x | bash -
dnf install -y nodejs
dnf module reset -y postgresql
dnf module enable -y postgresql:16
dnf install -y postgresql-server
postgresql-setup --initdb
sed -i -E 's/^(host\s+all\s+all\s+(127\.0\.0\.1\/32|::1\/128)\s+)ident/\1scram-sha-256/' /var/lib/pgsql/data/pg_hba.conf
systemctl enable --now postgresql
```

**Debian / Ubuntu**

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt-get install -y nodejs postgresql
systemctl enable --now postgresql
```

Check: `node -v` shows `v24` and `systemctl status postgresql` shows `active`.

## 4. Create the database

```bash
openssl rand -hex 24
```

Copy the result. It is the database password, asked for by the next command and needed in step 6.

```bash
sudo -u postgres createuser --pwprompt testify
sudo -u postgres createdb --owner=testify testify
```

## 5. Put the application in place

```bash
useradd --system --home-dir /opt/testify --shell /sbin/nologin testify
mkdir -p /opt/testify
tar -xzf /tmp/testify.tar.gz -C /opt/testify
chown -R testify:testify /opt/testify
cd /opt/testify
sudo -u testify -H npm ci
```

(On Debian / Ubuntu the shell is `/usr/sbin/nologin`.)

## 6. Configure it

```bash
cd /opt/testify
sudo -u testify cp .env.example .env
chmod 600 .env
openssl rand -hex 32   # use for AUTH_SECRET
openssl rand -hex 32   # use for SCORECARD_SECRET
nano .env
```

| Setting | Value |
|---|---|
| `DATABASE_URL` | `postgres://testify:DATABASE_PASSWORD@127.0.0.1:5432/testify` |
| `DB_SSL` | `false` |
| `AUTH_SECRET`, `SCORECARD_SECRET` | the two new random values |
| `APP_URL` | `https://testify.meritmax.co.in` |
| `PAYMENT_MODE` | `razorpay` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | test keys first, live keys once payment works |
| `RAZORPAY_WEBHOOK_SECRET` | a secret you choose, entered again in Razorpay (step 9) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | your mail server, `465`, `true` |
| `SMTP_USER`, `SMTP_PASSWORD` | the mailbox that sends mail |
| `SEED_DEFAULT_PASSWORD` | leave empty |

**Never leave `PAYMENT_MODE=simulated` on a live site.** It is a demo checkout that
lets a student mark a fee as paid without paying.

Keep `SCORECARD_SECRET` safe and do not change it later: scorecards already issued
would stop verifying.

## 7. Create the tables, build and start

```bash
cd /opt/testify
sudo -u testify -H npm run db:migrate
sudo -u testify -H npm run db:setup
sudo -u testify -H npm run build
```

`db:setup` asks for your administrator name, email and password. It adds fee plans,
subjects, topics and email templates, with no sample students.

**Do not run `npm run db:seed`**: it loads sample students, results and accounts.

Optional, to load the question papers and question images from the design. Run it now,
**before** editing Settings, because it sets the institution email:

```bash
sudo -u testify -H npx sequelize-cli db:seed --seed 20261227000001-testify-content.js
```

Start the application as a service:

```bash
cat > /etc/systemd/system/testify.service <<'EOF'
[Unit]
Description=TESTIFY examination portal
After=network.target postgresql.service

[Service]
User=testify
WorkingDirectory=/opt/testify
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start -- -H 127.0.0.1 -p 3000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now testify
sleep 5
curl -I http://127.0.0.1:3000
```

`200 OK` means it is running. If not, see `journalctl -u testify -n 50`.

## 8. Connect the subdomain

In DirectAdmin, signed in as `meritmax`:

1. **Subdomain Management** → add `testify`.
2. **SSL/TLS Certificates** → issue a free Let's Encrypt certificate that includes
   `testify.meritmax.co.in`.
3. Turn on the force-HTTPS (SSL redirect) option. Sign-in only works over `https`.

Then, as root:

```bash
httpd -M 2>/dev/null | grep -E 'proxy_http|headers'
```

Both modules should be listed. If not, ask your provider to enable them. Then:

```bash
F=/usr/local/directadmin/data/users/meritmax/domains/meritmax.co.in.cust_httpd
cat >> "$F" <<'EOF'
|*if SUB="testify"|
ProxyPreserveHost On
RequestHeader unset X-Forwarded-For
ProxyPass /.well-known !
ProxyPass / http://127.0.0.1:3000/
ProxyPassReverse / http://127.0.0.1:3000/
|*endif|
EOF
chown diradmin:diradmin "$F"
cd /usr/local/directadmin/custombuild && ./build rewrite_confs
```

Open `https://testify.meritmax.co.in`. If you see the panel's default page instead,
the block was not applied: your provider can add the same lines under
**Custom HTTPD Configurations** for this subdomain.

## 9. Finish in the application

1. Sign in at `https://testify.meritmax.co.in/login?as=admin`.
2. **Settings → Institution:** name, email, phone, address and GSTIN. They are
   blank on purpose, and GSTIN and address are printed on invoices.
3. **Settings:** scorecard signatory, and fee prices. The plans expire on
   31 March 2027.
4. Create batches, add questions, then create examinations.
5. In the Razorpay dashboard add the webhook
   `https://testify.meritmax.co.in/api/webhooks/razorpay` with the events
   `payment.captured`, `payment.failed` and `refund.processed`.

## 10. Test before students use it

- Register a test student and pay with Razorpay **test** keys.
- Check the invoice email arrives.
- Schedule an examination, write it, publish the result, download the scorecard
  and verify it.
- Load test with the number of students you expect to write at the same time.
- Then switch to live Razorpay keys and run `systemctl restart testify`.

---

## Backups

```bash
install -d -o postgres -g postgres -m 700 /var/backups/testify
echo '15 2 * * * postgres pg_dump -Fc -f /var/backups/testify/testify-$(date +\%a).dump testify' > /etc/cron.d/testify-backup
```

This keeps seven days of database backups on the same server. Also copy them, with
`/opt/testify/storage`, to another machine.

## Updating the site later

Pack and upload again (step 1), then:

```bash
systemctl stop testify
cd /opt/testify
rm -rf src public database
tar -xzf /tmp/testify.tar.gz -C /opt/testify
chown -R testify:testify /opt/testify
sudo -u testify -H npm ci
sudo -u testify -H npm run db:migrate
sudo -u testify -H npm run build
systemctl start testify
```

`.env` and `storage/` stay as they are: the archive does not contain them.
Never update during an examination.
