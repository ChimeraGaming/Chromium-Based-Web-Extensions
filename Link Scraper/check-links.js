async function getJson(url, options) {
  var res = await fetch(url, Object.assign({
    credentials: "omit",
    signal: AbortSignal.timeout(20000)
  }, options));
  return res.json();
}

var FILE_HOSTS = [
  {
    read: function (url) {
      var match = /(^|\.)mediafire\.com$/i.test(url.hostname) &&
        url.pathname.match(/^\/(?:file|file_premium|view|download)\/([a-z0-9]+)/i);
      return match ? match[1] : null;
    },
    check: async function (ids) {
      var answer = (await getJson(
        "https://www.mediafire.com/api/1.5/file/get_info.php?response_format=json&quick_key=" +
        ids.join(",")
      )).response;
      if (Number(answer.error) === 110) return ids.map(function () { return "dead"; });

      var found = new Set((answer.file_infos || [answer.file_info]).map(function (file) {
        return file && file.quickkey;
      }));
      var missing = new Set(String(answer.skipped || "").split(","));
      return ids.map(function (id) {
        return found.has(id) ? "ok" : missing.has(id) ? "dead" : "unknown";
      });
    }
  },
  {
    read: function (url) {
      if (!/(^|\.)mega\.(co\.)?nz$/i.test(url.hostname)) return null;
      var match = url.pathname.match(/^\/file\/([\w-]+)/) || url.hash.match(/^#!([\w-]+)/);
      return match ? match[1] : null;
    },
    check: async function (ids) {
      var answers = await getJson("https://g.api.mega.co.nz/cs", {
        method: "POST",
        body: JSON.stringify(ids.map(function (id) { return { a: "g", p: id }; }))
      });
      return ids.map(function (id, i) {
        var answer = answers[i];
        var code = answer && answer.e ? answer.e : answer;
        if (code === -9 || code === -16) return "dead";
        return answer && answer.s >= 0 ? "ok" : "unknown";
      });
    }
  },
  {
    read: function (url) {
      if (url.hostname !== "drive.google.com") return null;
      var match = url.pathname.match(/\/(file\/d|folders)\/([\w-]+)/);
      if (match) return (match[1] === "folders" ? "drive/folders/" : "file/d/") + match[2];
      var id = url.searchParams.get("id");
      return id ? "file/d/" + id : null;
    },
    check: function (ids) {
      return Promise.all(ids.map(async function (id) {
        var stop = new AbortController();
        var timer = setTimeout(function () { stop.abort(); }, 20000);
        try {
          var res = await fetch("https://drive.google.com/" + id, {
            credentials: "omit", signal: stop.signal
          });
          if (res.status === 404 || res.status === 410) return "dead";
          return res.ok && new URL(res.url).hostname === "drive.google.com" ? "ok" : "unknown";
        } catch (e) {
          return "unknown";
        } finally {
          clearTimeout(timer);
          stop.abort();
        }
      }));
    }
  }
];

async function checkLinks(addresses) {
  var answers = addresses.map(function () { return "unknown"; });

  await Promise.all(FILE_HOSTS.map(async function (host) {
    var places = [];
    var ids = [];
    addresses.forEach(function (address, i) {
      try {
        var id = host.read(new URL(address));
        if (!id) return;
        places.push(i);
        ids.push(id);
      } catch (e) {}
    });
    if (!ids.length) return;

    for (var attempt = 1; attempt <= 2; attempt++) {
      try {
        (await host.check(ids)).forEach(function (health, i) {
          answers[places[i]] = health;
        });
        return;
      } catch (e) {
        if (attempt === 1) await new Promise(function (done) { setTimeout(done, 1500); });
      }
    }
  }));
  return answers;
}
