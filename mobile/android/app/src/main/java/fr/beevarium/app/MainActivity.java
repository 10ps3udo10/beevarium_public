package fr.beevarium.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DicteePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
