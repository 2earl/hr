-- WP-21: the default onboarding tasks were in English; Turkish is the default for what a person
-- sees. Rewrites only tasks that still carry an original default title.

UPDATE onboarding_tasks SET title = 'KVKK / GDPR çalışan aydınlatma metnini okuyup onaylayın' WHERE title = 'Complete KVKK / GDPR employee privacy notice';
UPDATE onboarding_tasks SET title = '2earl Login hesabınızı ve geçiş anahtarı / iki adımlı doğrulamayı kurun' WHERE title = 'Verify 2earl Login & passkey / MFA setup';
UPDATE onboarding_tasks SET title = 'Yöneticinizle birebir tanışma görüşmesi' WHERE title = '1:1 welcome meeting with manager';
UPDATE onboarding_tasks SET title = 'İmzalı hizmet sözleşmesini ve gizlilik sözleşmesini yükleyin' WHERE title = 'Upload signed service agreement & NDA';
UPDATE onboarding_tasks SET title = 'Çalışan el kitabını ve izin politikasını okuyun' WHERE title = 'Review handbook and leave policy';
