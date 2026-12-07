-- ============================================================
-- CityWatch - Supabase (PostgreSQL) Database Schema & Seed Data
-- Run this entire script in Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Users Table
CREATE TABLE IF NOT EXISTS public.users (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    mobile VARCHAR(20),
    nid VARCHAR(30),
    dob DATE,
    role VARCHAR(20) NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'authority', 'admin')),
    profile_image TEXT DEFAULT '',
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Issues Table
CREATE TABLE IF NOT EXISTS public.issues (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(255) NOT NULL,
    image TEXT DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'resolved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Votes Table
CREATE TABLE IF NOT EXISTS public.votes (
    id BIGSERIAL PRIMARY KEY,
    issue_id BIGINT NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    vote VARCHAR(10) NOT NULL CHECK (vote IN ('up', 'down')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_issue_user_vote UNIQUE (issue_id, user_id)
);

-- 4. Announcements Table
CREATE TABLE IF NOT EXISTS public.announcements (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    created_by BIGINT REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Enable Row Level Security (RLS) on all public tables
-- Server-side APIs use the Service Role key; enabling RLS with no public policies
-- blocks unauthorized direct access via the public Data API.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- Grant explicit schema, table, and sequence access to service_role
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 6. Indexes for fast filtering & sorting
CREATE INDEX IF NOT EXISTS idx_issues_status ON public.issues(status);
CREATE INDEX IF NOT EXISTS idx_issues_user_id ON public.issues(user_id);
CREATE INDEX IF NOT EXISTS idx_votes_issue_id ON public.votes(issue_id);
CREATE INDEX IF NOT EXISTS idx_votes_user_id ON public.votes(user_id);
CREATE INDEX IF NOT EXISTS idx_announcements_created_by ON public.announcements(created_by);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);

-- 6. Storage Bucket for Uploaded Issue & Profile Images
INSERT INTO storage.buckets (id, name, public)
VALUES ('citywatch-images', 'citywatch-images', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public Read CityWatch Images'
    ) THEN
        CREATE POLICY "Public Read CityWatch Images"
        ON storage.objects FOR SELECT
        USING (bucket_id = 'citywatch-images');
    END IF;
END $$;

-- 7. Seed Default Users (Admin, Authority, Citizen)
INSERT INTO public.users (name, email, password, mobile, nid, dob, role, is_blocked)
VALUES
    ('System Admin', 'admin@citywatch.com', 'admin123', '01700000000', '1000000001', '1990-01-01', 'admin', FALSE),
    ('Dhaka Authority', 'authority@citywatch.com', 'authority123', '01711111111', '1000000002', '1988-05-15', 'authority', FALSE),
    ('Demo Citizen', 'citizen@citywatch.com', 'citizen123', '01722222222', '1000000003', '1998-08-20', 'citizen', FALSE)
ON CONFLICT (email) DO NOTHING;

-- 8. Seed Sample Urban Issues (uses static demo images in /demo-images/)
INSERT INTO public.issues (user_id, title, description, location, image, status)
SELECT u.id, v.title, v.description, v.location, v.image, v.status
FROM public.users u
CROSS JOIN (
    VALUES
        ('Broken Road Causing Traffic Jam', 'Large potholes on the main road are slowing down traffic and causing severe congestion during peak hours.', 'Mirpur 10, Dhaka', '/demo-images/broken-road.jpg', 'reviewed'),
        ('Non-Functioning Street Lights', 'Several street lights along the main avenue have been out for a week, making the road unsafe at night.', 'Dhanmondi 27, Dhaka', '/demo-images/street-lights.jpg', 'reviewed'),
        ('Garbage Accumulation in Residential Area', 'Uncollected waste has piled up near the corner bin and is causing foul odor in the neighborhood.', 'Uttara Sector 7, Dhaka', '/demo-images/garbage.jpg', 'resolved'),
        ('Open Drain Without Cover', 'An open stormwater drain near the footpath poses a serious safety hazard for pedestrians.', 'Banani Road 11, Dhaka', '/demo-images/open-drain.jpg', 'pending')
) AS v(title, description, location, image, status)
WHERE u.email = 'citizen@citywatch.com'
  AND NOT EXISTS (SELECT 1 FROM public.issues LIMIT 1);

-- 9. Seed Sample Announcement
INSERT INTO public.announcements (title, message, created_by)
SELECT 'Monsoon Drainage Cleaning Drive', 'Municipal teams are inspecting and clearing blocked drains across Dhaka North and South this week.', u.id
FROM public.users u
WHERE u.email = 'authority@citywatch.com'
  AND NOT EXISTS (SELECT 1 FROM public.announcements LIMIT 1);
