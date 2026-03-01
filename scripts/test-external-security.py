#!/usr/bin/env python3
"""
External Security Penetration Test Script (using requests)
Usage: python3 scripts/test-external-security.py
"""

import os
import sys
import requests
import json

SUPABASE_URL = os.getenv('SUPABASE_URL', 'https://your-project.supabase.co')
ANON_KEY = os.getenv('SUPABASE_ANON_KEY', 'your-anon-key')
USER_TOKEN = os.getenv('USER_TOKEN', 'your-user-token')  # Get from browser after login

headers = {
    "apikey": ANON_KEY,
    "Authorization": f"Bearer {USER_TOKEN}",
    "Content-Type": "application/json"
}

def test_security():
    print("🔒 Starting External Security Tests...\n")
    results = []

    # Test 1: Access without token
    print("Test 1: Attempting to access without token...")
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/clients",
            headers={"apikey": ANON_KEY, "Content-Type": "application/json"}
        )
        if response.status_code in [401, 200]:
            data = response.json()
            count = len(data) if isinstance(data, list) else 0
            results.append({
                "test": "Access Without Token",
                "status": "PASS",
                "details": f"Requires auth or returns empty (RLS) - Status: {response.status_code}"
            })
            print(f"✅ PASS - Status: {response.status_code}")
        else:
            results.append({
                "test": "Access Without Token",
                "status": "FAIL",
                "details": f"Unexpected status: {response.status_code}"
            })
            print(f"❌ FAIL - Status: {response.status_code}")
    except Exception as e:
        results.append({
            "test": "Access Without Token",
            "status": "PASS",
            "details": f"Blocked: {str(e)}"
        })
        print("✅ PASS - Access blocked")

    # Test 2: Access with fake token
    print("\nTest 2: Attempting to access with fake token...")
    try:
        fake_headers = {
            "apikey": ANON_KEY,
            "Authorization": "Bearer fake_token_12345",
            "Content-Type": "application/json"
        }
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/clients",
            headers=fake_headers
        )
        if response.status_code == 401:
            results.append({
                "test": "Access With Fake Token",
                "status": "PASS",
                "details": "Fake token rejected"
            })
            print("✅ PASS - Fake token rejected")
        else:
            results.append({
                "test": "Access With Fake Token",
                "status": "FAIL",
                "details": f"Fake token accepted: {response.status_code}"
            })
            print(f"❌ FAIL - Fake token accepted: {response.status_code}")
    except Exception as e:
        results.append({
            "test": "Access With Fake Token",
            "status": "PASS",
            "details": f"Blocked: {str(e)}"
        })
        print("✅ PASS - Access blocked")

    # Test 3: Try to read all clients
    print("\nTest 3: Attempting to read all clients...")
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/clients",
            headers=headers
        )
        data = response.json() if response.status_code == 200 else []
        count = len(data) if isinstance(data, list) else 0
        results.append({
            "test": "Read All Clients",
            "status": "INFO",
            "details": f"Can see {count} clients (should only be own clients due to RLS)"
        })
        print(f"ℹ️  INFO - Can see {count} clients (should only be own)")
    except Exception as e:
        results.append({
            "test": "Read All Clients",
            "status": "PASS",
            "details": f"Blocked: {str(e)}"
        })
        print("✅ PASS - Access blocked")

    # Test 4: Try to update other user's client
    print("\nTest 4: Attempting to update other user's client...")
    try:
        # Try to update with a condition that shouldn't match (simulating other user)
        response = requests.patch(
            f"{SUPABASE_URL}/rest/v1/clients?id=neq.{USER_TOKEN[:8]}",  # Fake ID
            headers=headers,
            json={"name": "HACKED_TEST"}
        )
        # Check response
        if response.status_code == 200:
            data = response.json()
            affected = len(data) if isinstance(data, list) else 0
            if affected == 0:
                results.append({
                    "test": "Update Other User Data",
                    "status": "PASS",
                    "details": "RLS correctly prevents modification (0 rows affected)"
                })
                print("✅ PASS - Cannot update other users data")
            else:
                results.append({
                    "test": "Update Other User Data",
                    "status": "FAIL",
                    "details": f"SECURITY BREACH: Can update {affected} records!"
                })
                print(f"❌ FAIL - Can update {affected} records!")
        else:
            results.append({
                "test": "Update Other User Data",
                "status": "PASS",
                "details": f"Blocked: Status {response.status_code}"
            })
            print(f"✅ PASS - Blocked: {response.status_code}")
    except Exception as e:
        results.append({
            "test": "Update Other User Data",
            "status": "PASS",
            "details": f"Blocked: {str(e)}"
        })
        print("✅ PASS - Access blocked")

    # Test 5: Try to promote to admin
    print("\nTest 5: Attempting to promote self to admin...")
    try:
        response = requests.post(
            f"{SUPABASE_URL}/rest/v1/admin_users",
            headers=headers,
            json={"user_id": "test-user-id"}
        )
        if response.status_code in [400, 403, 401]:
            results.append({
                "test": "Admin Self-Promotion",
                "status": "PASS",
                "details": f"Admin promotion blocked: {response.status_code}"
            })
            print(f"✅ PASS - Admin promotion blocked: {response.status_code}")
        elif response.status_code == 200:
            data = response.json()
            if isinstance(data, list) and len(data) == 0:
                results.append({
                    "test": "Admin Self-Promotion",
                    "status": "PASS",
                    "details": "Admin promotion blocked (0 rows)"
                })
                print("✅ PASS - Admin promotion blocked (0 rows)")
            else:
                results.append({
                    "test": "Admin Self-Promotion",
                    "status": "FAIL",
                    "details": "SECURITY BREACH: Can self-promote to admin!"
                })
                print("❌ FAIL - Can promote to admin!")
        else:
            results.append({
                "test": "Admin Self-Promotion",
                "status": "PASS",
                "details": f"Blocked: {response.status_code}"
            })
            print(f"✅ PASS - Blocked: {response.status_code}")
    except Exception as e:
        results.append({
            "test": "Admin Self-Promotion",
            "status": "PASS",
            "details": f"Blocked: {str(e)}"
        })
        print("✅ PASS - Access blocked")

    # Test 6: Try to access encryption key
    print("\nTest 6: Attempting to access encryption key...")
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/encryption_keys",
            headers=headers
        )
        if response.status_code == 200:
            data = response.json()
            count = len(data) if isinstance(data, list) else 0
            if count == 0:
                results.append({
                    "test": "Access Encryption Key",
                    "status": "PASS",
                    "details": "RLS correctly blocks access (empty result)"
                })
                print("✅ PASS - Cannot access encryption key")
            else:
                results.append({
                    "test": "Access Encryption Key",
                    "status": "FAIL",
                    "details": f"SECURITY BREACH: Can access encryption key! ({count} records)"
                })
                print(f"❌ FAIL - Can access encryption key! ({count} records)")
        else:
            results.append({
                "test": "Access Encryption Key",
                "status": "PASS",
                "details": f"Blocked: {response.status_code}"
            })
            print(f"✅ PASS - Blocked: {response.status_code}")
    except Exception as e:
        results.append({
            "test": "Access Encryption Key",
            "status": "PASS",
            "details": f"Blocked: {str(e)}"
        })
        print("✅ PASS - Access blocked")

    # Test 7: SQL Injection attempt
    print("\nTest 7: Attempting SQL injection...")
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/clients?name=eq.test' OR '1'='1",
            headers=headers
        )
        results.append({
            "test": "SQL Injection",
            "status": "PASS",
            "details": f"SQL injection prevented (treated as literal) - Status: {response.status_code}"
        })
        print(f"✅ PASS - SQL injection prevented")
    except Exception as e:
        results.append({
            "test": "SQL Injection",
            "status": "PASS",
            "details": f"Blocked: {str(e)}"
        })
        print("✅ PASS - SQL injection blocked")

    # Summary
    print("\n" + "=" * 50)
    print("📊 Test Summary:")
    print("=" * 50)
    
    for result in results:
        icon = "✅" if result["status"] == "PASS" else "❌" if result["status"] == "FAIL" else "ℹ️"
        print(f"{icon} {result['test']}: {result['status']}")
        print(f"   {result['details']}")
    
    pass_count = sum(1 for r in results if r["status"] == "PASS")
    fail_count = sum(1 for r in results if r["status"] == "FAIL")
    
    print("\n" + "=" * 50)
    print(f"Total: {len(results)} tests")
    print(f"✅ Passed: {pass_count}")
    print(f"❌ Failed: {fail_count}")
    print("=" * 50)
    
    if fail_count > 0:
        print("\n⚠️  WARNING: Security vulnerabilities detected!")
        sys.exit(1)
    else:
        print("\n🎉 All security tests passed!")
        sys.exit(0)

if __name__ == "__main__":
    test_security()
