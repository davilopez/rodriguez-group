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
            Color(red: 0.961, green: 0.937, blue: 0.878) // #F5EFE0
                .ignoresSafeArea()
            WebAppView()
                .ignoresSafeArea()
        }
    }
}
