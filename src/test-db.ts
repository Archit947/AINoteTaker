// Quick test — verify Supabase connection and schema
import { getSupabaseAdmin } from './config/supabase';
import './config/env';

async function test() {
  console.log('\n🔍 Testing Supabase connection...\n');

  const supabase = getSupabaseAdmin();

  // Test 1: List meetings table
  console.log('1️⃣ Testing meetings table...');
  const { data, error } = await supabase.from('meetings').select('*').limit(1);
  if (error) {
    console.error('   ❌ Error:', error.message);
    console.error('   Details:', JSON.stringify(error, null, 2));

    if (error.message.includes('schema cache')) {
      console.log('\n💡 FIX: Go to Supabase Dashboard → Settings → API → Click "Reload schema cache"');
      console.log('   Or wait a few minutes for the cache to auto-refresh.\n');
    }

    if (error.message.includes('relation') && error.message.includes('does not exist')) {
      console.log('\n💡 FIX: Run the schema.sql file in Supabase SQL Editor');
      console.log('   File: supabase/schema.sql\n');
    }
  } else {
    console.log('   ✅ Meetings table accessible!', `(${data?.length || 0} rows)`);
  }

  // Test 2: Try inserting a test meeting
  console.log('\n2️⃣ Testing meeting insert...');
  const { data: inserted, error: insertErr } = await supabase
    .from('meetings')
    .insert({
      title: 'Test Meeting',
      meeting_url: 'https://zoom.us/j/123456',
      platform: 'zoom',
      status: 'scheduled',
    })
    .select()
    .single();

  if (insertErr) {
    console.error('   ❌ Insert error:', insertErr.message);
    console.error('   Details:', JSON.stringify(insertErr, null, 2));
  } else {
    console.log('   ✅ Insert successful! ID:', inserted.id);

    // Clean up test record
    await supabase.from('meetings').delete().eq('id', inserted.id);
    console.log('   🗑️ Test record cleaned up');
  }

  console.log('\n✅ Test complete!\n');
}

test().catch(console.error);
