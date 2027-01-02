package com.sjlee.web.toy.global.config;

import com.sjlee.web.toy.global.interceptor.AdminInterceptor;
import com.sjlee.web.toy.global.interceptor.LoginInterceptor;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@RequiredArgsConstructor
public class WebConfig implements WebMvcConfigurer {

    private final AdminInterceptor adminInterceptor;
    private final LoginInterceptor loginInterceptor;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {

        registry.addInterceptor(adminInterceptor)
                .addPathPatterns("/admin/**")
                .excludePathPatterns(
                        "/css/**",
                        "/js/**",
                        "/images/**"
                );

        registry.addInterceptor(loginInterceptor)
                .addPathPatterns("/members/home", "/api/dashboard/**");
    }
}
