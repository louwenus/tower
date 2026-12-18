package com.mwa.screenshotjob;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;

import com.google.gson.Gson;
import com.google.gson.JsonObject;

public final class HttpApi {

    private static final Logger LOG = LogManager.getLogger("ScreenshotJob");
    private static final Gson GSON = new Gson();
    private static final ExecutorService WORKERS = Executors.newFixedThreadPool(4, runnable -> {
        Thread thread = new Thread(runnable, "ScreenshotJob-HTTP-worker");
        thread.setDaemon(true);
        return thread;
    });

    private static volatile boolean started;

    private HttpApi() {}

    public static synchronized void start() {
        if (started) return;
        started = true;
        Thread thread = new Thread(HttpApi::acceptLoop, "ScreenshotJob-HTTP");
        thread.setDaemon(true);
        thread.start();
    }

    private static void acceptLoop() {
        try (ServerSocket server = new ServerSocket(Config.port, 50, InetAddress.getByName("127.0.0.1"))) {
            LOG.info("Screenshot Job API listening on http://127.0.0.1:{}", Config.port);
            while (true) {
                Socket socket = server.accept();
                WORKERS.submit(() -> handle(socket));
            }
        } catch (Throwable error) {
            LOG.error("Screenshot Job HTTP server stopped", error);
        }
    }

    private static void handle(Socket socket) {
        try (Socket client = socket) {
            client.setSoTimeout(60_000);
            InputStream in = new BufferedInputStream(client.getInputStream());
            OutputStream out = client.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null || requestLine.isEmpty()) return;
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                write(out, 400, error("bad request line"));
                return;
            }
            String method = parts[0].toUpperCase(Locale.ROOT);
            String path = parts[1];
            int query = path.indexOf('?');
            if (query >= 0) path = path.substring(0, query);

            Map<String, String> headers = new HashMap<>();
            String line;
            while ((line = readLine(in)) != null && !line.isEmpty()) {
                int colon = line.indexOf(':');
                if (colon > 0) headers.put(line.substring(0, colon).trim().toLowerCase(Locale.ROOT),
                    line.substring(colon + 1).trim());
            }

            if ("GET".equals(method) && "/health".equals(path)) {
                JsonObject json = new JsonObject();
                json.addProperty("ok", true);
                json.addProperty("mod", "screenshotjob");
                json.addProperty("version", "1.0.9");
                json.addProperty("port", Config.port);
                json.addProperty("busy", JobManager.INSTANCE.busy());
                json.addProperty("queue", JobManager.INSTANCE.queueSize());
                write(out, 200, json);
                return;
            }

            if ("OPTIONS".equals(method)) {
                write(out, 204, null);
                return;
            }

            if (!"POST".equals(method) || !"/render".equals(path)) {
                write(out, 404, error("unknown endpoint"));
                return;
            }

            if (!Config.token.isEmpty()) {
                String authorization = headers.get("authorization");
                if (authorization == null || !authorization.equals("Bearer " + Config.token)) {
                    write(out, 401, error("invalid bearer token"));
                    return;
                }
            }

            int length = 0;
            try {
                if (headers.containsKey("content-length")) length = Integer.parseInt(headers.get("content-length"));
            } catch (NumberFormatException ignored) {
                length = -1;
            }
            if (length < 0 || length > 64 * 1024 * 1024) {
                write(out, 413, error("missing or too large Content-Length"));
                return;
            }
            byte[] body = new byte[length];
            readFully(in, body);

            JobRequest request;
            try {
                request = JobRequest.parse(new String(body, StandardCharsets.UTF_8));
            } catch (Exception error) {
                write(out, 400, error(error.getMessage() == null ? error.toString() : error.getMessage()));
                return;
            }

            try {
                JobResult result = JobManager.INSTANCE.submit(request)
                    .get(Config.jobTimeoutSeconds, TimeUnit.SECONDS);
                write(out, 200, result.toJson());
            } catch (TimeoutException error) {
                write(out, 504, error("render job timed out"));
            } catch (ExecutionException error) {
                Throwable cause = error.getCause() == null ? error : error.getCause();
                write(out, 500, error("render job failed: " + cause));
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                write(out, 500, error("interrupted"));
            }
        } catch (Throwable error) {
            LOG.warn("HTTP request failed", error);
        }
    }

    private static JsonObject error(String message) {
        JsonObject json = new JsonObject();
        json.addProperty("ok", false);
        json.addProperty("error", message == null ? "unknown error" : message);
        return json;
    }

    private static void write(OutputStream out, int status, JsonObject body) throws IOException {
        byte[] payload = body == null ? new byte[0] : GSON.toJson(body).getBytes(StandardCharsets.UTF_8);
        String reason = status == 200 ? "OK"
            : status == 204 ? "No Content"
                : status == 400 ? "Bad Request"
                    : status == 401 ? "Unauthorized" : status == 404 ? "Not Found" : status == 413 ? "Payload Too Large"
                        : status == 504 ? "Gateway Timeout" : "Internal Server Error";
        String head = "HTTP/1.1 " + status + " " + reason + "\r\n" + "Content-Type: application/json; charset=utf-8\r\n"
            + "Content-Length: " + payload.length + "\r\n" + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.US_ASCII));
        out.write(payload);
        out.flush();
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        int value;
        while ((value = in.read()) != -1) {
            if (value == '\n') break;
            if (value != '\r') buffer.write(value);
        }
        if (value == -1 && buffer.size() == 0) return null;
        return new String(buffer.toByteArray(), StandardCharsets.US_ASCII);
    }

    private static void readFully(InputStream in, byte[] buffer) throws IOException {
        int offset = 0;
        while (offset < buffer.length) {
            int read = in.read(buffer, offset, buffer.length - offset);
            if (read < 0) throw new IOException("unexpected end of request body");
            offset += read;
        }
    }
}
