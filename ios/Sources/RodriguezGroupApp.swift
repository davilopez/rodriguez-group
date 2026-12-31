import SwiftUI

@main
struct RodriguezGroupApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.light)
        }
    }
}

struct ContentView: View {
    var body: some View {
        ZStack {
            Color(red: 0.918, green: 0.969, blue: 0.945) // #EAF7F1
                .ignoresSafeArea()
            WebAppView()
                .ignoresSafeArea()
        }
    }
}
