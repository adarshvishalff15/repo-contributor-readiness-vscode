import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;

class AppTest {
    @Test
    void greetingMatchesExpected() {
        assertEquals("Hello from Java fixture", new App().greeting());
    }
}
