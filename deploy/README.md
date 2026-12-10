# Windows deployment kit

Builds one self-contained release folder that runs on a Windows server either in a CMD window
(**blackbox**) or as a **Windows service**, with IIS in front as a reverse proxy. The full guide
is [docs/windows-iis-deployment.md](../docs/windows-iis-deployment.md); use
[docs/deploy-checklist.md](../docs/deploy-checklist.md) for every installation or update.

```text
deploy/
├── build.bat / build.ps1   build machine: produce a release into staging/
├── server/                 files shipped inside every release
│   ├── setup.bat           blackbox: prepare + run in this window
│   ├── run.bat             blackbox: run again
│   ├── service.bat         service: install | start | stop | restart | status | remove
│   ├── deploy.ps1          the engine behind the three scripts
│   ├── deploy_tools.py     Python checks used by deploy.ps1 (config, database, password)
│   ├── env.server.example  server settings template (shipped as .env.example)
│   ├── service.xml         WinSW template (rendered into service\<APP_SHORT_NAME>.xml)
│   ├── web.config          IIS: proxy everything to 127.0.0.1:<APP_PORT>
│   ├── certs/README.txt    where the corporate CA goes (certs\ca.cer, never committed)
│   ├── release.gitignore   shipped as .gitignore
│   └── README.txt          operator quick card
├── .gitignore              keeps staging/, *.exe and test server state out of git
└── staging/                generated, git-ignored
```

On the server, setup also creates `secrets\app.env` (generated `AUTH_SECRET_KEY`, prompted
database password), which overrides `.env` and is never part of a release.

## Build (developer machine, needs Node.js, npm and uv)

```bat
deploy\build.bat           :: folder + zip in deploy\staging\
deploy\build.bat -NoZip    :: folder only
```

Optional: place `WinSW-x64.exe` v2.14.2 in `deploy\server\` to include it (the SHA-256 is
checked; it is never downloaded or committed).

## Run (server)

Copy the release folder to a permanent local path, for example `D:\Apps\myapp`, then:

| Method | First time | Later | Update |
| --- | --- | --- | --- |
| Blackbox | `setup.bat` | `run.bat` | close window, copy release over, `setup.bat` |
| Service (elevated) | `service.bat install` | `service.bat start`/`stop`/`status` | `service.bat stop`, copy release over, `service.bat start` |

For IIS, set the site's physical path to that same folder and grant the app pool read access
(see `README.txt`). The port comes from `APP_PORT` in `.env`.
