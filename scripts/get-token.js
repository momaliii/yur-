// Script to get access token from browser
// Run this in browser console after logging in

// Method 1: If supabase client is available globally
if (typeof window !== 'undefined' && window.supabase) {
  window.supabase.auth.getSession().then(({ data: { session }, error }) => {
    if (error) {
      console.error('Error getting session:', error);
    } else if (session?.access_token) {
      console.log('\n✅ Access Token Found:');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log(session.access_token);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('\n📋 Copy the token above');
      console.log(`Token length: ${session.access_token.length} characters`);
      console.log(`Token parts: ${session.access_token.split('.').length} (should be 3)`);
      
      // Also copy to clipboard if possible
      if (navigator.clipboard) {
        navigator.clipboard.writeText(session.access_token).then(() => {
          console.log('✅ Token copied to clipboard!');
        });
      }
    } else {
      console.error('❌ No session found. Please log in first.');
    }
  });
} else {
  console.log('⚠️  Supabase client not found in window object');
  console.log('\nTry this instead:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`
// If you have supabase client variable
const { data: { session } } = await supabase.auth.getSession();
console.log('Token:', session?.access_token);

// Or from localStorage
const authData = localStorage.getItem('sb-xxx-auth-token');
if (authData) {
  const parsed = JSON.parse(authData);
  console.log('Token:', parsed.access_token);
}
  `);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}
