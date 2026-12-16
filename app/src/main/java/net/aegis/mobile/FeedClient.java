package net.aegis.mobile;

import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.*;

public final class FeedClient {
    public final int status;
    public final byte[] body;

    public FeedClient(String endpoint, String auth, String version) throws IOException, URISyntaxException {
        URI uri = new URI(endpoint);
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null ||
                uri.getRawUserInfo() != null || uri.getRawQuery() != null ||
                uri.getRawFragment() != null || !("/live".equals(uri.getRawPath()) ||
                "/snapshot".equals(uri.getRawPath())) || auth == null ||
                !auth.matches("Bearer [!-~]{32,512}")) {
            throw new IOException("Invalid feed request");
        }
        HttpsURLConnection c = (HttpsURLConnection) uri.toURL().openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(5000);
            c.setReadTimeout(8000);
            c.setRequestProperty("Authorization", auth);
            c.setRequestProperty("Accept-Encoding", "identity");
            if (version != null && version.matches("[0-9a-f]{64}")) {
                c.setRequestProperty("X-Aegis-Version", version);
            }
            int code = c.getResponseCode();
            if (code != 200) {
                status = code == 401 || code == 403 ? code : 502;
                body = new byte[0];
                return;
            }
            final int max = 8 * 1024 * 1024;
            if (c.getContentLengthLong() > max) throw new IOException("Feed too large");
            try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (out.size() + n > max) throw new IOException("Feed too large");
                    out.write(buf, 0, n);
                }
                body = out.toByteArray();
                status = 200;
            }
        } finally {
            c.disconnect();
        }
    }
}
