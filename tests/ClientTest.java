import net.aegis.mobile.FeedClient;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

public class ClientTest {
    public static void main(String[] args) throws Exception {
        String endpoint = System.getenv("TEST_URL");
        String auth = "Bearer " + System.getenv("AEGIS_TOKEN");
        FeedClient result = new FeedClient(endpoint, auth, null);
        if (result.status != 200 || !new String(result.body, StandardCharsets.UTF_8).contains("\"ready\": true"))
            throw new AssertionError("No monitor");
        if (new FeedClient(endpoint, auth + "x", null).status != 401) throw new AssertionError("Auth");
        for (String bad : new String[]{endpoint.replace("https:", "http:"), endpoint + "?q=1",
                endpoint + "#bad", endpoint + "/other", endpoint.replace("://", "://user@")}) {
            try {
                new FeedClient(bad, auth, null);
                throw new AssertionError("Unexpected URL allowed");
            } catch (IOException expected) {}
        }
        System.out.println("HTTPS client, authentication and endpoint checks passed");
    }
}
